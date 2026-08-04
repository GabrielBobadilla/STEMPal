const { generateJSON } = require('../config/gemini');

const SYSTEM_REVIEWER = 'Educational AI assistant. Analyze the uploaded study material and generate an original, accurate reviewer. Return valid JSON only, no markdown.';

const MAX_CONTENT_LENGTH = 20000;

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

module.exports = { generateReviewerFromDocument, generateReviewerFromTopic, normalizeReviewer, buildReviewerPrompt, buildTopicReviewerPrompt };
