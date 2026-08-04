const crypto = require('crypto');
const path = require('path');
const utilPdfService = require('../utils/pdfService');

let pdfjs = null;
try { pdfjs = require('pdfjs-dist/legacy/build/pdf.js'); } catch (e) { try { pdfjs = require('pdfjs-dist'); } catch (e2) { pdfjs = null; } }

if (pdfjs && typeof globalThis.pdfjsWorker === 'undefined') {
  try {
    const { WorkerMessageHandler } = require('pdfjs-dist/legacy/build/pdf.worker.js');
    if (WorkerMessageHandler) globalThis.pdfjsWorker = { WorkerMessageHandler };
  } catch (e) {
    try {
      const { WorkerMessageHandler } = require('pdfjs-dist/build/pdf.worker.js');
      if (WorkerMessageHandler) globalThis.pdfjsWorker = { WorkerMessageHandler };
    } catch (e2) { /* worker not bundled; pdf.js may fall back to its own loader */ }
  }
}

const MAX_SIZE = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.pdf'];

const validateFile = (file) => {
  if (!file) throw new Error('No file uploaded. Make sure the field name is "pdf".');
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (file.mimetype !== 'application/pdf' && !ALLOWED_EXTENSIONS.includes(ext)) {
    throw new Error('Only PDF (.pdf) files are supported.');
  }
  if (file.size > MAX_SIZE) {
    throw new Error('File exceeds the 20 MB size limit.');
  }
};

const extractText = async (buffer) => {
  if (!pdfjs) throw new Error('PDF text extraction library is not available.');
  if (!buffer || buffer.length === 0) throw new Error('Empty file buffer.');
  try {
    const data = new Uint8Array(buffer);
    const pdf = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
    let text = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(item => item.str || '').join(' ') + '\n';
    }
    return (text || '').trim();
  } catch (error) {
    throw new Error(`PDF text extraction failed: ${error.message}`);
  }
};

const computeHash = (buffer) => crypto.createHash('md5').update(buffer).digest('hex');

module.exports = {
  ...utilPdfService,
  validateFile,
  extractText,
  computeHash,
  MAX_SIZE,
};
