require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';

const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

const generateContent = async (prompt, systemInstruction = '') => {
  const model = genAI.getGenerativeModel({
    model: GEMINI_MODEL,
    systemInstruction: systemInstruction || undefined,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 4096,
      topP: 0.95,
      topK: 40,
    },
  });

  const result = await model.generateContent(prompt);
  const response = result.response;

  if (!response.candidates || response.candidates.length === 0) {
    throw new Error('Gemini returned no candidates. Content may have been blocked by safety filters.');
  }

  const candidate = response.candidates[0];
  if (candidate.finishReason === 'SAFETY') {
    throw new Error('Gemini blocked the response due to safety filters. Try rephrasing your request.');
  }

  const text = response.text();
  if (!text) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }

  return text;
};

const generateJSON = async (prompt, systemInstruction = '') => {
  const model = genAI.getGenerativeModel({
    model: GEMINI_MODEL,
    systemInstruction: systemInstruction || undefined,
    generationConfig: {
      temperature: 0.5,
      maxOutputTokens: 4096,
      topP: 0.95,
      topK: 40,
      responseMimeType: 'application/json',
    },
  });

  const result = await model.generateContent(prompt);
  const response = result.response;

  if (!response.candidates || response.candidates.length === 0) {
    throw new Error('Gemini returned no candidates.');
  }

  const candidate = response.candidates[0];
  if (candidate.finishReason === 'SAFETY') {
    throw new Error('Gemini blocked the response due to safety filters.');
  }

  const text = response.text();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  return parseJSON(text);
};

const extractAndRepairJSON = (text) => {
  let cleaned = String(text)
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstBracket = cleaned.indexOf('[');
  const firstBrace = cleaned.indexOf('{');
  let startIdx = -1;
  if (firstBracket >= 0 && firstBrace >= 0) startIdx = Math.min(firstBracket, firstBrace);
  else if (firstBracket >= 0) startIdx = firstBracket;
  else if (firstBrace >= 0) startIdx = firstBrace;
  if (startIdx >= 0) cleaned = cleaned.substring(startIdx);

  const lastBracket = cleaned.lastIndexOf(']');
  const lastBrace = cleaned.lastIndexOf('}');
  let endIdx = -1;
  if (lastBracket >= 0 && lastBrace >= 0) endIdx = Math.max(lastBracket, lastBrace) + 1;
  else if (lastBracket >= 0) endIdx = lastBracket + 1;
  else if (lastBrace >= 0) endIdx = lastBrace + 1;
  if (endIdx > startIdx) cleaned = cleaned.substring(0, endIdx);

  let result = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) { result += ch; escaped = false; continue; }
      if (ch === '\\') { escaped = true; result += ch; continue; }
      if (ch === '"') { inString = false; result += ch; continue; }
      if (ch === '\n' || ch === '\r') { result += '\\n'; continue; }
      if (ch === '\t') { result += '\\t'; continue; }
      result += ch;
    } else {
      if (ch === '"') inString = true;
      result += ch;
    }
  }
  return result;
};

let jsonRepair = null;
try { const m = require('jsonrepair'); jsonRepair = m.jsonrepair || m.repair || m; } catch (e) { jsonRepair = null; }

const parseJSON = (text) => {
  try {
    return JSON.parse(text);
  } catch (e1) {
    const repaired = extractAndRepairJSON(text);
    try {
      return JSON.parse(repaired);
    } catch (e2) {
      if (jsonRepair) {
        try {
          return JSON.parse(jsonRepair(repaired));
        } catch (e3) {
          throw new Error(`AI returned invalid JSON. Details: ${e3.message}`);
        }
      }
      throw new Error(`AI returned invalid JSON. Details: ${e2.message}`);
    }
  }
};

module.exports = { generateContent, generateJSON, parseJSON };
