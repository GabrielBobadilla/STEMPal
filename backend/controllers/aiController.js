const { GoogleGenerativeAI } = require('@google/generative-ai');
const { MODELS, getRequestConfig } = require('../config/gemini');

const testConnection = async (req, res) => {
  const { apiKey, model, demoMode } = getRequestConfig();

  if (demoMode) {
    return res.json({
      connected: false,
      mode: 'demo',
      message: 'Demo mode is on. Turn it off to use Gemini AI.',
    });
  }

  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    return res.status(400).json({
      connected: false,
      message: 'No API key configured. Add one in Settings > AI and Gemini.',
    });
  }

  const selectedModel = model || MODELS[0];

  try {
    const client = new GoogleGenerativeAI(key);
    const result = await client.getGenerativeModel({ model: selectedModel })
      .generateContent('Reply with exactly OK.');
    const response = result?.response || result;

    return res.json({
      connected: true,
      model: selectedModel,
      message: `Connected with ${selectedModel}.`,
      sample: String(response?.text?.() || '').trim(),
    });
  } catch (error) {
    return res.status(400).json({
      connected: false,
      model: selectedModel,
      message: error?.message || 'Connection failed.',
    });
  }
};

module.exports = { testConnection };
