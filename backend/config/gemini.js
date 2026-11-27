const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');

// Load ../.env regardless of the directory the server was started from.
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const { GoogleGenerativeAI } = require('@google/generative-ai');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

/*
 * Settings > AI and Gemini sends the user's key/model per request. An async
 * local store keeps that config isolated to the request that supplied it.
 */
const requestStore = new AsyncLocalStorage();
const clients = new Map();

const geminiMiddleware = (req, res, next) => {
  requestStore.run({
    apiKey: String(req.get('X-Stempal-Gemini-Key') || '').trim(),
    model: String(req.get('X-Stempal-Gemini-Model') || '').trim(),
    demoMode: String(req.get('X-Stempal-Demo-Mode') || '') === 'true',
  }, next);
};

const getRequestConfig = () => requestStore.getStore() || {};

const getClient = () => {
  const { apiKey, demoMode } = getRequestConfig();
  if (demoMode) return null;
  const key = apiKey || GEMINI_API_KEY;
  if (!key) return null;
  if (!clients.has(key)) clients.set(key, new GoogleGenerativeAI(key));
  return clients.get(key);
};

const getModels = () => {
  const { model } = getRequestConfig();
  if (!model) return MODELS;
  return [model, ...MODELS.filter((candidate) => candidate !== model)];
};

// Use explicit, currently available models first. The `*-latest` aliases are
// kept as fallbacks because they can occasionally return 503 during spikes.
const PREFERRED_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
];

const MODELS = [...new Set([
  ...String(process.env.GEMINI_MODEL || '').split(','),
  ...String(process.env.GEMINI_FALLBACK_MODELS || '').split(','),
  ...PREFERRED_MODELS,
].map((model) => model.trim()).filter(Boolean))];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableError = (error) => {
  const status = Number(error?.status || error?.response?.status || error?.code || 0);
  if ([408, 429, 500, 502, 503, 504].includes(status)) return true;
  const message = String(error?.message || '').toLowerCase();
  return /high demand|overloaded|rate limit|too many requests|temporarily unavailable|service unavailable|fetch failed|network error|timeout|timed out|503|429/.test(message);
};

const isAuthError = (error) => {
  const status = Number(error?.status || error?.response?.status || error?.code || 0);
  if ([401, 403].includes(status)) return true;
  return /api key not valid|api_key_invalid|unauthorized|permission denied/i.test(String(error?.message || ''));
};

const buildGenerationConfig = (options = {}) => ({
  temperature: options.temperature ?? 0.7,
  maxOutputTokens: options.maxOutputTokens ?? 8192,
  topP: options.topP ?? 0.95,
  topK: options.topK ?? 40,
  ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
});

/**
 * Send a request to Gemini, automatically retrying transient failures and
 * falling back to another available model when one is overloaded (HTTP 503).
 */
const callWithFallback = async (label, config, request) => {
  if (getRequestConfig().demoMode) {
    throw new Error('Demo mode is on. Turn it off in Settings > AI and Gemini to use Gemini AI.');
  }

  const genAI = getClient();
  if (!genAI) {
    throw new Error('Gemini is not configured. Add a key in Settings > AI and Gemini, or set GEMINI_API_KEY in backend/.env.');
  }

  let lastError = null;
  const models = getModels();

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await request(genAI.getGenerativeModel({ model, ...config }));
        const response = result?.response || result;

        if (!response?.candidates?.length) {
          throw new Error('Gemini returned no candidates. The content may have been blocked by safety filters.');
        }

        const candidate = response.candidates[0];
        if (candidate.finishReason === 'SAFETY') {
          throw new Error('Gemini blocked the response due to safety filters. Try rephrasing your request.');
        }

        const text = response.text?.();
        if (!text || !String(text).trim()) {
          throw new Error('Gemini returned an empty response. Please try again.');
        }

        return String(text);
      } catch (error) {
        lastError = error;
        if (process.env.GEMINI_DEBUG) {
          console.warn(`[Gemini] ${model} attempt ${attempt + 1} failed:`, error.message);
        }

        if (isAuthError(error)) {
          throw new Error('Gemini API key is invalid or unauthorized. Check GEMINI_API_KEY in backend/.env.');
        }

        if (isRetryableError(error) && attempt === 0) {
          await sleep(400 + Math.floor(Math.random() * 250));
          continue;
        }

        // Non-retryable for this model (e.g. 404) — move to the next model.
        break;
      }
    }
  }

  throw new Error(
    `Gemini ${label} failed on all configured models (${models.join(', ')}). ` +
    `Last error: ${lastError?.message || 'unknown error'}`
  );
};

const generateContent = async (prompt, systemInstruction = '', options = {}) => {
  return callWithFallback(
    'content generation',
    {
      systemInstruction: systemInstruction || undefined,
      generationConfig: buildGenerationConfig(options),
    },
    (model) => model.generateContent(prompt)
  );
};

const generateContentFromParts = async (parts, systemInstruction = '', options = {}) => {
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('No content parts were provided to Gemini.');
  }
  return callWithFallback(
    'document analysis',
    {
      systemInstruction: systemInstruction || undefined,
      generationConfig: buildGenerationConfig(options),
    },
    (model) => model.generateContent(parts)
  );
};

const generateJSON = async (prompt, systemInstruction = '', options = {}) => {
  const text = await generateContent(prompt, systemInstruction, {
    ...options,
    temperature: options.temperature ?? 0.4,
    responseMimeType: 'application/json',
  });
  return parseJSON(text);
};

const generateJSONFromParts = async (parts, systemInstruction = '', options = {}) => {
  const text = await generateContentFromParts(parts, systemInstruction, {
    ...options,
    temperature: options.temperature ?? 0.3,
    responseMimeType: 'application/json',
  });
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
  for (let i = 0; i < cleaned.length; i += 1) {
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
try {
  const module = require('jsonrepair');
  jsonRepair = module.jsonrepair || module.repair || module;
} catch (error) {
  jsonRepair = null;
}

const parseJSON = (text) => {
  try {
    return JSON.parse(text);
  } catch (error1) {
    const repaired = extractAndRepairJSON(text);
    try {
      return JSON.parse(repaired);
    } catch (error2) {
      if (jsonRepair) {
        try {
          return JSON.parse(jsonRepair(repaired));
        } catch (error3) {
          throw new Error(`AI returned invalid JSON. Details: ${error3.message}`);
        }
      }
      throw new Error(`AI returned invalid JSON. Details: ${error2.message}`);
    }
  }
};

module.exports = {
  generateContent,
  generateContentFromParts,
  generateJSON,
  generateJSONFromParts,
  parseJSON,
  MODELS,
  geminiMiddleware,
  getRequestConfig,
};
