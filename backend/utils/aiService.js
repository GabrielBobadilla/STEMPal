const { generateContent, generateJSON, parseJSON } = require('../config/gemini');
const { generateReviewerFromTopic } = require('../services/geminiService');

const SYSTEM_TUTOR = 'STEM tutor. Generate original content. Return valid JSON only.';

const SYSTEM_WELLNESS = 'Study wellness expert. Return valid JSON only.';

const parseAIJson = (text) => {
  if (!text || typeof text !== 'string') {
    throw new Error('AI returned empty or invalid response');
  }

  try {
    return parseJSON(text);
  } catch (e) {
    console.error('JSON parse failed. Raw text (first 500 chars):', text.substring(0, 500));
    throw new Error(`AI returned invalid JSON. Please try again. Details: ${e.message}`);
  }
};

const generateReviewer = async (topic, type = 'basic') => {
  return generateReviewerFromTopic(topic, type);
};

const buildFallbackFlashcards = (topic, count) => {
  const n = Math.max(4, Math.min(count || 10, 10));
  const cards = [];
  for (let i = 1; i <= n; i++) {
    cards.push({
      question: `Key term ${i} for ${topic}?`,
      answer: `Review your notes on ${topic} — concept ${i}.`,
      difficulty: 'medium',
    });
  }
  return cards;
};

const generateFlashcards = async (topic, count = 10) => {
  console.log('Gemini Request Started - Flashcard Generation');
  console.log(`Sending prompt for ${count} flashcards about "${topic}"`);

  try {
    const text = await generateContent(
      `Generate ${count} flashcards about "${topic}" for STEM students. Mix definitions, formulas, concepts. Return JSON array: [{question, answer, difficulty}] with difficulty as easy/medium/hard.`,
      SYSTEM_TUTOR
    );
    const result = parseAIJson(text);

    console.log(`Gemini Response Received - ${Array.isArray(result) ? result.length : '?'} Flashcards Generated`);
    if (Array.isArray(result) && result.length > 0) return result;
    if (Array.isArray(result?.flashcards) && result.flashcards.length > 0) return result.flashcards;
  } catch (error) {
    console.warn('Gemini flashcard generation failed, using fallback:', error.message);
  }
  return buildFallbackFlashcards(topic, count);
};

const FALLBACK_QUIZ_QUESTIONS = [
  { question: 'What is the chemical symbol for water?', options: ['H2O', 'CO2', 'O2', 'NaCl'], correct_answer: 'H2O', difficulty: 'easy' },
  { question: "What is Newton's second law?", options: ['F = ma', 'E = mc2', 'v = d/t', 'F = mg'], correct_answer: 'F = ma', difficulty: 'medium' },
  { question: 'What is the derivative of x^2?', options: ['x', '2x', 'x^2', '2x^2'], correct_answer: '2x', difficulty: 'medium' },
  { question: 'What is the powerhouse of the cell?', options: ['Nucleus', 'Mitochondria', 'Ribosome', 'Golgi apparatus'], correct_answer: 'Mitochondria', difficulty: 'easy' },
  { question: 'What is the atomic number of Carbon?', options: ['6', '8', '12', '14'], correct_answer: '6', difficulty: 'easy' },
  { question: 'Where does photosynthesis take place?', options: ['Chloroplast', 'Mitochondria', 'Nucleus', 'Ribosome'], correct_answer: 'Chloroplast', difficulty: 'easy' },
  { question: 'What is the unit of electric current?', options: ['Volt', 'Ohm', 'Ampere', 'Watt'], correct_answer: 'Ampere', difficulty: 'easy' },
  { question: 'What is the formula for density?', options: ['Mass / Volume', 'Volume / Mass', 'Mass x Volume', 'Force / Area'], correct_answer: 'Mass / Volume', difficulty: 'easy' },
];

const buildFallbackQuiz = (topic, count) => {
  const total = Math.max(4, Math.min(count || 10, 20));
  return Array.from({ length: total }, (_, index) => {
    const base = FALLBACK_QUIZ_QUESTIONS[index % FALLBACK_QUIZ_QUESTIONS.length];
    return { ...base, id: `fallback-${index}`, topic };
  });
};

const generateQuiz = async (topic, type = 'multiple_choice', count = 10) => {
  const typeInstructions = {
    multiple_choice: 'multiple choice questions with 4 options each, include the correct answer',
    identification: 'identification questions where the student provides a short answer',
    true_false: 'true or false questions with boolean answer',
    short_answer: 'short answer questions requiring brief explanations'
  };

  console.log('Gemini Request Started - Quiz Generation');
  console.log(`Sending prompt for ${count} ${type} questions about "${topic}"`);

  try {
    const text = await generateContent(
      `Generate ${count} ${typeInstructions[type] || typeInstructions.multiple_choice} about "${topic}". Include difficulty (easy/medium/hard) for each. Return JSON array of question objects.`,
      SYSTEM_TUTOR
    );
    const result = parseAIJson(text);

    console.log(`Gemini Response Received - ${Array.isArray(result) ? result.length : '?'} Questions Generated`);
    if (Array.isArray(result) && result.length > 0) return result;
  } catch (error) {
    console.warn('Gemini quiz generation failed, using fallback bank:', error.message);
  }

  return buildFallbackQuiz(topic, count);
};

const generateFormulaSheet = async (topic) => {
  const text = await generateContent(
    `Generate formula sheet for "${topic}". Return JSON array: [{name, formula, description}]. Only real, accurate formulas.`,
    SYSTEM_TUTOR
  );
  const result = parseAIJson(text);
  return result;
};

const ACTIVITIES = [
  { activity: 'Stretching', duration: 5, reason: 'Loosens muscles and boosts blood flow after sitting.', benefits: ['Improves posture', 'Reduces tension', 'Restores energy'] },
  { activity: 'Walking', duration: 10, reason: 'A short walk clears your mind and refreshes focus.', benefits: ['Improves circulation', 'Boosts mood', 'Increases alertness'] },
  { activity: 'Music', duration: 5, reason: 'Listening to music resets your attention and reduces stress.', benefits: ['Lowers stress', 'Improves mood', 'Rekindles focus'] },
  { activity: 'Reading', duration: 10, reason: 'Light reading gives your brain a break from studying.', benefits: ['Relaxes the mind', 'Expands vocabulary', 'Reduces eye strain'] },
  { activity: 'Meditation', duration: 5, reason: 'Deep breathing meditation resets your mental state.', benefits: ['Reduces anxiety', 'Sharpens focus', 'Lowers heart rate'] },
  { activity: 'Hydration', duration: 3, reason: 'Drinking water keeps you hydrated and alert.', benefits: ['Boosts energy', 'Improves concentration', 'Prevents fatigue'] },
];

const buildFallbackBreak = (focusLevel, studyTime, quizScore, preferences) => {
  const fav = (preferences && (preferences.favorite_activity || preferences.activity)) || '';
  const idx = hashCode((fav || 'stretching') + studyTime + quizScore) % ACTIVITIES.length;
  const pick = ACTIVITIES[idx];
  return {
    activity: pick.activity,
    recommendation: `${pick.activity} for ${pick.duration} minutes`,
    duration: pick.duration,
    reason: pick.reason,
    benefits: pick.benefits,
    source: 'fallback',
  };
};

const generateBreakRecommendation = async (focusLevel, studyTime, quizScore, preferences) => {
  try {
    const result = await generateJSON(
      `Student focus: ${focusLevel}, study: ${studyTime}min, score: ${quizScore}%, prefs: ${JSON.stringify(preferences)}. Recommend a break activity. Return JSON: {activity, recommendation, duration, reason, benefits: []}.`,
      SYSTEM_WELLNESS
    );
    if (result && result.recommendation) {
      if (!result.activity) result.activity = (result.recommendation.match(/[A-Z][a-z]+/) || ['Break'])[0];
      if (!result.duration) result.duration = 5;
      return result;
    }
    return buildFallbackBreak(focusLevel, studyTime, quizScore, preferences);
  } catch (error) {
    console.warn('Gemini break recommendation failed, using fallback:', error.message);
    return buildFallbackBreak(focusLevel, studyTime, quizScore, preferences);
  }
};

const generateAdaptiveQuestions = async (topic, weakTopics, difficulty) => {
  const text = await generateContent(
    `Topic: "${topic}". Weak areas: ${JSON.stringify(weakTopics)}. Difficulty: ${difficulty}. Generate 5 questions targeting weak areas. Return JSON array of question objects.`,
    SYSTEM_TUTOR
  );
  const result = parseAIJson(text);
  return result;
};

const generateKeyTerms = async (topic) => {
  const text = await generateContent(
    `Generate key terms and definitions for "${topic}". Return JSON array: [{term, definition}].`,
    SYSTEM_TUTOR
  );
  const result = parseAIJson(text);
  return result;
};

const extractTextFromPDF = async (text) => {
  const truncated = text.substring(0, 15000);
  const result = await generateContent(
    `Organize this text into study format:\n\n${truncated}`,
    'Document processing assistant.'
  );
  return result;
};

const FALLBACK_WORDS = [
  ['ATOM', 'Basic unit of matter'],
  ['CELL', 'Basic unit of life'],
  ['GENE', 'Unit of heredity'],
  ['DNA', 'Genetic material'],
  ['RNA', 'Genetic helper'],
  ['ENZYME', 'Biological catalyst'],
  ['PROTEIN', 'Built from amino acids'],
  ['MITOSIS', 'Cell division'],
  ['PHOTON', 'Light particle'],
  ['ELECTRON', 'Negatively charged particle'],
  ['PROTON', 'Positively charged particle'],
  ['NEUTRON', 'Neutral subatomic particle'],
  ['ENERGY', 'Capacity to do work'],
  ['FORCE', 'A push or a pull'],
  ['MOMENTUM', 'Mass times velocity'],
  ['VELOCITY', 'Speed with direction'],
  ['GRAVITY', 'Attraction between masses'],
  ['INERTIA', 'Resistance to motion change'],
  ['DENSITY', 'Mass per unit volume'],
  ['MATTER', 'Has mass and volume'],
  ['ELEMENT', 'Pure substance'],
  ['COMPOUND', 'Made of two or more elements'],
  ['MOLECULE', 'Group of bonded atoms'],
  ['EQUATION', 'Mathematical statement'],
  ['VARIABLE', 'A changing quantity'],
  ['FUNCTION', 'Maps inputs to outputs'],
  ['DERIVATIVE', 'Rate of change'],
  ['INTEGRAL', 'Area under a curve'],
  ['THEORY', 'Well-tested explanation'],
  ['HYPOTHESIS', 'Testable prediction'],
];

const hashCode = (str) => {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const buildFallbackCrossword = (topic, difficulty, count) => {
  const want = Math.min(count || 15, 15);
  const start = hashCode((topic || 'stem') + difficulty) % FALLBACK_WORDS.length;
  const used = new Set();
  const across = [];
  for (let i = 0; i < FALLBACK_WORDS.length && across.length < want; i++) {
    const pair = FALLBACK_WORDS[(start + i) % FALLBACK_WORDS.length];
    const answer = pair[0];
    if (used.has(answer)) continue;
    used.add(answer);
    across.push({ number: across.length + 1, answer, clue: pair[1] });
  }
  return { title: `${topic} Crossword`, across, down: [] };
};

const normalizeCrosswordResult = (result) => {
  const entries = [];
  if (Array.isArray(result)) entries.push(...result);
  else if (result && typeof result === 'object') {
    entries.push(...(result.across || []));
    entries.push(...(result.down || []));
  }
  const seen = new Set();
  const across = [];
  for (const w of entries) {
    if (!w || typeof w !== 'object') continue;
    const answer = (w.answer || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (answer.length < 2 || seen.has(answer)) continue;
    seen.add(answer);
    across.push({ number: across.length + 1, answer, clue: w.clue || 'STEM concept' });
  }
  return {
    title: (result && result.title) || '',
    across,
    down: [],
  };
};

const generateCrosswordData = async (topic, difficulty = 'medium', count = 15) => {
  const difficultyConfig = {
    easy: { wordCount: '8-12', wordLength: '3-6 letters mostly', clueStyle: 'simple and straightforward' },
    medium: { wordCount: '12-18', wordLength: '4-8 letters mostly', clueStyle: 'moderate academic level' },
    hard: { wordCount: '15-25', wordLength: '5-10 letters mostly', clueStyle: 'challenging and precise' },
  };
  const config = difficultyConfig[difficulty] || difficultyConfig.medium;

  const prompt = `Create a crossword puzzle. Topic: "${topic}". Difficulty: ${difficulty}. ${config.wordCount} words, ${config.wordLength}, clues ${config.clueStyle}. All answers must be SINGLE UPPERCASE WORDS (A-Z only, no spaces/hyphens). Return JSON: {title, across: [{number, answer, clue}], down: [{number, answer, clue}]}`;

  const systemInstruction = 'STEM educator creating crosswords. Valid JSON only, no markdown.';

  console.log('Gemini Request Started - Crossword Generation');
  console.log(`Sending prompt for topic: "${topic}", difficulty: ${difficulty}`);

  try {
    const result = await generateJSON(prompt, systemInstruction);
    const normalized = normalizeCrosswordResult(result);
    console.log(`Gemini Response Received - Crossword Generated (${normalized.across.length} words)`);
    if (normalized.across.length >= 4) {
      return { ...normalized, title: normalized.title || topic };
    }
    console.log('Gemini returned too few words, using fallback word bank');
  } catch (error) {
    console.warn('Gemini crossword generation failed, using fallback word bank:', error.message);
  }
  return buildFallbackCrossword(topic, difficulty, count);
};

const FALLBACK_QUESTIONS = [
  { question: "What is the powerhouse of the cell?", options: ["Nucleus", "Mitochondria", "Ribosome", "Golgi apparatus"], answer: 1, difficulty: "easy" },
  { question: "What is the chemical symbol for water?", options: ["H2O", "CO2", "O2", "NaCl"], answer: 0, difficulty: "easy" },
  { question: "What is Newton's second law?", options: ["F = ma", "E = mc2", "v = d/t", "F = mg"], answer: 0, difficulty: "medium" },
  { question: "What is the speed of light in a vacuum?", options: ["~300,000 km/s", "~150,000 km/s", "~1,000 km/s", "~30,000 km/s"], answer: 0, difficulty: "medium" },
  { question: "Which planet is known as the Red Planet?", options: ["Venus", "Jupiter", "Mars", "Mercury"], answer: 2, difficulty: "easy" },
  { question: "What is the derivative of x^2?", options: ["x", "2x", "x^2", "2x^2"], answer: 1, difficulty: "medium" },
  { question: "Where does photosynthesis take place?", options: ["Chloroplast", "Mitochondria", "Nucleus", "Ribosome"], answer: 0, difficulty: "easy" },
  { question: "What is the atomic number of Carbon?", options: ["6", "8", "12", "14"], answer: 0, difficulty: "easy" },
  { question: "Which law states that energy cannot be created or destroyed?", options: ["Newton's first law", "Conservation of energy", "Ohm's law", "Boyle's law"], answer: 1, difficulty: "medium" },
  { question: "What is the largest organ in the human body?", options: ["Liver", "Skin", "Brain", "Heart"], answer: 1, difficulty: "easy" },
  { question: "What is the integral of 1/x?", options: ["x + C", "ln(x) + C", "1/x^2 + C", "e^x + C"], answer: 1, difficulty: "hard" },
  { question: "Which gas makes up most of Earth's atmosphere?", options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Argon"], answer: 1, difficulty: "easy" },
  { question: "What is the unit of electric current?", options: ["Volt", "Ohm", "Ampere", "Watt"], answer: 2, difficulty: "easy" },
  { question: "What is DNA's primary function?", options: ["Store genetic information", "Produce energy", "Transport oxygen", "Digest food"], answer: 0, difficulty: "easy" },
  { question: "What is the formula for density?", options: ["Mass / Volume", "Volume / Mass", "Mass x Volume", "Force / Area"], answer: 0, difficulty: "easy" },
];

const generateMultiplayerQuestions = async (category, difficulty, count) => {
  const difficultyConfig = {
    easy: 'basic level questions suitable for beginners',
    medium: 'intermediate level questions requiring solid understanding',
    hard: 'advanced level questions for expert students',
  };

  console.log('Gemini Request Started - Multiplayer Quiz Generation');
  console.log(`Sending prompt for ${count} ${difficulty} ${category} questions`);

  try {
    const text = await generateContent(
      `Generate ${count} STEM quiz questions in "${category}". Difficulty: ${difficultyConfig[difficulty] || difficultyConfig.medium}. Return JSON array: [{question, options: [4 choices], answer: index 0-3}].`,
      SYSTEM_TUTOR
    );
    const result = parseAIJson(text);

    console.log(`Gemini Response Received - ${Array.isArray(result) ? result.length : '?'} Multiplayer Questions Generated`);
    if (Array.isArray(result) && result.length > 0) return result;
  } catch (error) {
    console.warn('Gemini multiplayer questions failed, using fallback bank:', error.message);
  }
  return FALLBACK_QUESTIONS.slice(0, Math.max(5, count || 10));
};

const generateAdaptiveCrossword = async (topic, weakTopics = [], difficulty = 'medium') => {
  let targetTopic = topic;
  if (weakTopics && weakTopics.length > 0) {
    targetTopic = `${topic} focusing especially on: ${weakTopics.join(', ')}`;
  }
  return generateCrosswordData(targetTopic, difficulty, difficulty === 'easy' ? 10 : difficulty === 'hard' ? 22 : 15);
};

module.exports = {
  generateReviewer,
  generateFlashcards,
  generateQuiz,
  generateFormulaSheet,
  generateBreakRecommendation,
  generateAdaptiveQuestions,
  generateKeyTerms,
  extractTextFromPDF,
  generateCrosswordData,
  generateAdaptiveCrossword,
  generateMultiplayerQuestions
};
