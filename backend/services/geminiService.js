const { generateJSON, generateContentFromParts } = require('../config/gemini');

const SYSTEM_REVIEWER = 'Educational AI assistant. Analyze the uploaded study material and generate an original, accurate reviewer. Return valid JSON only, no markdown.';

const MAX_CONTENT_LENGTH = 20000;
const MAX_PDF_BYTES = 12 * 1024 * 1024;

/**
 * Read a PDF (including scanned/image-only pages) with Gemini's document
 * vision. Used when a PDF has no embedded text layer.
 */
const extractTextFromPDFBuffer = async (buffer) => {
  if (!buffer || !buffer.length) throw new Error('No PDF data was provided.');
  if (buffer.length > MAX_PDF_BYTES) {
    throw new Error('This scanned PDF is too large for AI reading (12 MB limit). Please upload a smaller PDF.');
  }

  const parts = [
    {
      text: 'Transcribe all readable text from this document, including text inside images or scans. Keep the original order, headings, bullets and wording. Return only the transcribed text, with no introduction or commentary.',
    },
    {
      inlineData: {
        mimeType: 'application/pdf',
        data: Buffer.from(buffer).toString('base64'),
      },
    },
  ];

  const text = await generateContentFromParts(
    parts,
    'You are an accurate document transcription assistant. Read text from PDFs and scanned images.',
    { temperature: 0.1, maxOutputTokens: 8192 }
  );

  return String(text).trim();
};

const buildReviewerPrompt = (content) => {
  const truncated = content.substring(0, MAX_CONTENT_LENGTH);
  return `You are an educational AI assistant.

Analyze the uploaded study material and generate:

1. A concise reviewer
2. Key concepts
3. Important definitions
4. Topic summaries
5. Flashcards (Question and Answer format)
6. 10 multiple-choice questions
7. Difficulty level (Easy, Medium, Hard)

Return a JSON object with EXACTLY this shape (valid JSON only, no markdown):
{
  "reviewer": "concise paragraph summarizing the material",
  "summary": "short paragraph",
  "keyConcepts": [{"term": "concept", "definition": "explanation"}],
  "definitions": [{"term": "term", "definition": "definition"}],
  "topicSummaries": [{"topic": "topic name", "summary": "summary"}],
  "flashcards": [{"question": "question", "answer": "answer"}],
  "quizQuestions": [{"question": "question", "options": ["option A", "option B", "option C", "option D"], "answer": 0, "explanation": "why", "difficulty": "easy"}],
  "difficulty": "Easy"
}

Generate 10 multiple-choice questions in quizQuestions. Base everything ONLY on the provided document content. Do not invent facts.

Document Content:
${truncated}`;
};

const normalizeReviewer = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('AI returned invalid reviewer data.');
  }
  const asArray = (value) => (Array.isArray(value) ? value : []);
  return {
    reviewer: typeof data.reviewer === 'string' ? data.reviewer : '',
    summary: typeof data.summary === 'string' && data.summary ? data.summary : data.reviewer || '',
    keyConcepts: asArray(data.keyConcepts),
    definitions: asArray(data.definitions),
    topicSummaries: asArray(data.topicSummaries),
    flashcards: asArray(data.flashcards),
    quizQuestions: asArray(data.quizQuestions),
    difficulty: typeof data.difficulty === 'string' && data.difficulty ? data.difficulty : 'Medium',
  };
};

const generateReviewerFromDocument = async (content) => {
  if (!content || !content.trim()) throw new Error('No document text was extracted.');
  const result = await generateJSON(buildReviewerPrompt(content), SYSTEM_REVIEWER);
  return normalizeReviewer(result);
};

const buildTopicReviewerPrompt = (topic, type = 'basic') => {
  const typeLine = {
    basic: 'Generate a general study reviewer.',
    detailed: 'Generate a detailed study reviewer with extensive explanations and practice.',
    exam: 'Generate an exam-focused reviewer with practice questions.',
  }[type] || 'Generate a general study reviewer.';

  return `You are an educational AI assistant.

Create a study reviewer for the topic "${topic}". ${typeLine}

Return a JSON object with EXACTLY this shape (valid JSON only, no markdown):
{
  "reviewer": "concise paragraph summarizing the topic",
  "summary": "short paragraph",
  "keyConcepts": [{"term": "concept", "definition": "explanation"}],
  "definitions": [{"term": "term", "definition": "definition"}],
  "topicSummaries": [{"topic": "subtopic name", "summary": "summary"}],
  "flashcards": [{"question": "question", "answer": "answer"}],
  "quizQuestions": [{"question": "question", "options": ["option A", "option B", "option C", "option D"], "answer": 0, "explanation": "why", "difficulty": "easy"}],
  "difficulty": "Easy"
}

Generate 10 multiple-choice questions in quizQuestions. Base everything on accurate STEM knowledge for the topic. Do not invent facts.`;
};

const generateReviewerFromTopic = async (topic, type = 'basic') => {
  if (!topic || !topic.trim()) throw new Error('Topic is required.');
  const result = await generateJSON(buildTopicReviewerPrompt(topic, type), SYSTEM_REVIEWER);
  return normalizeReviewer(result);
};

module.exports = {
  generateReviewerFromDocument,
  generateReviewerFromTopic,
  extractTextFromPDFBuffer,
  normalizeReviewer,
  buildReviewerPrompt,
  buildTopicReviewerPrompt,
};
