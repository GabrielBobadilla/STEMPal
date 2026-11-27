const fs = require('fs');
const os = require('os');
const path = require('path');
const supabase = require('../config/supabase');
const { deleteFile, uploadToSupabase, getPublicUrl, createSignedUrl, extractStoragePath } = require('../middleware/upload');
const pdfService = require('../utils/pdfService');
const aiService = require('../utils/aiService');
const geminiService = require('../services/geminiService');

const uploadPDF = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No PDF file uploaded. Make sure the field name is "pdf".' });

    const filePath = `${req.user.id}/${Date.now()}-${req.file.originalname}`;
    try {
      await uploadToSupabase('pdfs', filePath, req.file.buffer, req.file.mimetype);
    } catch (uploadErr) {
      console.error('Supabase storage upload error:', uploadErr);
      return res.status(500).json({ message: 'Failed to store PDF file.', detail: uploadErr.message });
    }

    const { data: row, error } = await supabase.from('pdf_uploads').insert({
      user_id: req.user.id,
      filename: req.file.originalname,
      original_name: req.file.originalname,
      file_size: req.file.size,
      file_path: filePath,
      extracted_text: null,
      ocr_used: false,
      created_at: new Date().toISOString()
    }).select().single();

    if (error) {
      console.error('Insert PDF record error:', error);
      return res.status(500).json({ message: 'Failed to save PDF record.', detail: error.message });
    }

    res.status(201).json({ message: 'PDF uploaded.', id: row.id, filename: req.file.originalname });
  } catch (error) {
    console.error('Upload PDF error:', error);
    res.status(500).json({ message: 'Upload failed.', detail: error.message });
  }
};

const processPDF = async (req, res) => {
  try {
    const { id } = req.params;
    const { data: pdf } = await supabase.from('pdf_uploads').select('*').eq('id', id).single();
    if (!pdf || pdf.user_id !== req.user.id) {
      return res.status(404).json({ message: 'PDF not found.' });
    }

    let text = '';
    let ocrUsed = false;
    let fileBuffer = null;

    const downloadPDF = async () => {
      if (fileBuffer) return fileBuffer;
      if (!pdf.file_path) throw new Error('PDF file path is missing.');
      const downloadUrl = pdf.file_path.startsWith('http')
        ? pdf.file_path
        : await createSignedUrl('pdfs', pdf.file_path, 600);
      const response = await fetch(downloadUrl);
      if (!response.ok) throw new Error(`Could not download PDF (${response.status}).`);
      fileBuffer = Buffer.from(await response.arrayBuffer());
      return fileBuffer;
    };

    if (pdf.extracted_text) {
      text = pdf.extracted_text;
    } else if (pdfService.extractTextWithOCR && pdf.file_path) {
      try {
        const buffer = await downloadPDF();
        const tmpPath = path.join(os.tmpdir(), `stempal-pdf-${Date.now()}.pdf`);
        fs.writeFileSync(tmpPath, buffer);
        const result = await pdfService.extractTextWithOCR(tmpPath);
        text = result.text;
        ocrUsed = result.ocrUsed;
        try { fs.unlinkSync(tmpPath); } catch {}
      } catch (e) {
        console.warn('Local OCR failed, trying Gemini document vision:', e.message);
      }
    }

    // Image-only PDFs/scans often defeat Tesseract. Gemini can read the PDF
    // page images directly, so use it whenever local extraction came up empty.
    if ((!text || text.trim().length < 40) && pdf.file_path) {
      try {
        text = await geminiService.extractTextFromPDFBuffer(await downloadPDF());
        ocrUsed = true;
      } catch (e) {
        console.warn('Gemini document vision failed:', e.message);
      }
    }

    if (text) {
      await supabase.from('pdf_uploads').update({ extracted_text: text, ocr_used: ocrUsed }).eq('id', id);
    }

    let organized = null;
    if (text) {
      try {
        organized = await aiService.extractTextFromPDF(text);
      } catch (e) {
        console.warn('Organize PDF text failed, returning raw text only:', e.message);
      }
    }
    res.json({ message: 'PDF processed.', extracted_text: text, organized, ocr_used: ocrUsed });
  } catch (error) {
    console.error('Process PDF error:', error);
    res.status(500).json({ message: 'Failed to process PDF.' });
  }
};

const getPDFs = async (req, res) => {
  try {
    const { data: rows } = await supabase.from('pdf_uploads')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });
    const pdfs = (rows || []).map(data => ({
      id: data.id, filename: data.filename, original_name: data.original_name,
      file_size: data.file_size, ocr_used: data.ocr_used, upload_date: data.created_at
    }));
    res.json(pdfs);
  } catch (error) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const getPDF = async (req, res) => {
  try {
    const { data: row } = await supabase.from('pdf_uploads').select('*').eq('id', req.params.id).single();
    if (!row || row.user_id !== req.user.id) {
      return res.status(404).json({ message: 'PDF not found.' });
    }
    res.json(row);
  } catch (error) {
    res.status(500).json({ message: 'Server error.' });
  }
};

const deletePDF = async (req, res) => {
  try {
    const { data: row } = await supabase.from('pdf_uploads').select('*').eq('id', req.params.id).single();
    if (!row || row.user_id !== req.user.id) {
      return res.status(404).json({ message: 'PDF not found.' });
    }
    if (row.file_path) {
      await deleteFile(row.file_path, 'pdfs');
    }
    await supabase.from('pdf_uploads').delete().eq('id', req.params.id);
    res.json({ message: 'PDF deleted.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error.' });
  }
};

module.exports = { uploadPDF, processPDF, getPDFs, getPDF, deletePDF };
