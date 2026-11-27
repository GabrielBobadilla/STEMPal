const os = require('os');
const path = require('path');
const fs = require('fs');
const supabase = require('../config/supabase');
const aiService = require('../utils/aiService');
const pdfService = require('../services/pdfService');
const geminiService = require('../services/geminiService');
const { uploadToSupabase } = require('../middleware/upload');

const awardXp = async (userId, xp, reason) => {
  try {
    const { data: user } = await supabase.from('users').select('total_xp').eq('id', userId).single();
    const newTotalXp = (user?.total_xp || 0) + xp;
    await supabase.from('xp_log').insert({
      user_id: userId,
      xp_earned: xp,
      reason,
      created_at: new Date().toISOString()
    });
    await supabase.from('users').update({
      total_xp: newTotalXp,
      updated_at: new Date().toISOString()
    }).eq('id', userId);
  } catch (error) {
    console.warn('XP award failed:', error.message);
  }
};

const mapReviewerRow = (row) => {
  const c = row.content || {};
  const isPdf = row.reviewer_type === 'pdf';
  return {
    id: row.id,
    kind: isPdf ? 'pdf' : 'topic',
    fileName: isPdf ? (row.title || c.fileName || '') : '',
    uploadedDate: row.created_at,
    summary: c.summary || '',
    keyConcepts: c.keyConcepts || [],
    definitions: c.definitions || [],
    topicSummaries: c.topicSummaries || [],
    flashcards: c.flashcards || [],
    quizQuestions: c.quizQuestions || [],
    difficulty: c.difficulty || 'Medium',
    originalText: c.originalText || '',
    content: row.content,
  };
};

const uploadReviewer = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No PDF file uploaded. Make sure the field name is "pdf".' });
    }

    try {
      pdfService.validateFile(req.file);
    } catch (validateError) {
      return res.status(400).json({ message: validateError.message });
    }

    const fileName = req.file.originalname;
    const fileHash = pdfService.computeHash(req.file.buffer);

    const { data: cached } = await supabase
      .from('generated_reviewers')
      .select('*')
      .eq('user_id', req.user.id)
      .eq('reviewer_type', 'pdf')
      .eq('content->>fileHash', fileHash)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cached) {
      return res.json({
        message: 'Reviewer loaded from cache.',
        cached: true,
        id: cached.id,
        reviewer: mapReviewerRow(cached)
      });
    }

    const filePath = `reviewers/${req.user.id}/${Date.now()}-${fileName}`;
    try {
      await uploadToSupabase('reviewers', filePath, req.file.buffer, req.file.mimetype);
    } catch (uploadErr) {
      console.error('Supabase storage upload error:', uploadErr);
      return res.status(500).json({ message: 'Failed to store PDF file.', detail: uploadErr.message });
    }

    let originalText = await pdfService.extractText(req.file.buffer);
    let extraction = 'text-layer';

    // Scanned PDFs have no embedded text. Let Gemini read the pages directly
    // (including images) instead of failing with "No document text".
    if (!originalText || originalText.trim().length < 40) {
      console.log('PDF has no usable text layer; using Gemini document vision.');
      originalText = await geminiService.extractTextFromPDFBuffer(req.file.buffer);
      extraction = 'gemini-vision';
    }

    if (!originalText || originalText.trim().length < 10) {
      return res.status(422).json({ message: 'No readable text was found in this PDF. Try a clearer scan.' });
    }

    const aiResult = await geminiService.generateReviewerFromDocument(originalText);

    const content = {
      source: 'pdf',
      extraction,
      fileName,
      filePath,
      fileSize: req.file.size,
      fileHash,
      originalText,
      summary: aiResult.summary,
      keyConcepts: aiResult.keyConcepts,
      definitions: aiResult.definitions,
      topicSummaries: aiResult.topicSummaries,
      flashcards: aiResult.flashcards,
      quizQuestions: aiResult.quizQuestions,
      difficulty: aiResult.difficulty,
    };

    const { data: row, error: insertError } = await supabase.from('generated_reviewers').insert({
      user_id: req.user.id,
      title: fileName,
      topic: fileName,
      reviewer_type: 'pdf',
      content,
      created_at: new Date().toISOString()
    }).select().single();
    if (insertError) throw insertError;

    await awardXp(req.user.id, 25, `Generated AI reviewer from ${fileName}`);

    res.status(201).json({
      message: 'Reviewer generated from PDF.',
      id: row.id,
      cached: false,
      reviewer: mapReviewerRow(row)
    });
  } catch (error) {
    console.error('Upload reviewer error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to generate reviewer from PDF.' });
  }
};

const regenerateReviewer = async (req, res) => {
  try {
    const { data: row } = await supabase
      .from('generated_reviewers')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (!row || row.user_id !== req.user.id) {
      return res.status(404).json({ message: 'Reviewer not found.' });
    }
    if (row.reviewer_type !== 'pdf' || !row.content?.originalText) {
      return res.status(400).json({ message: 'No extracted document text available to regenerate from.' });
    }

    const aiResult = await geminiService.generateReviewerFromDocument(row.content.originalText);
    const content = { ...row.content, ...aiResult };

    const { data: updated, error } = await supabase
      .from('generated_reviewers')
      .update({ content })
      .eq('id', row.id)
      .select()
      .single();
    if (error) throw error;

    await awardXp(req.user.id, 10, `Regenerated AI reviewer for ${row.title || row.file_name || ''}`);

    res.json({ message: 'Reviewer regenerated.', id: updated.id, reviewer: mapReviewerRow(updated) });
  } catch (error) {
    console.error('Regenerate reviewer error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to regenerate reviewer.' });
  }
};

const downloadReviewerPDF = async (req, res) => {
  try {
    const { data: row } = await supabase
      .from('generated_reviewers')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (!row || row.user_id !== req.user.id) {
      return res.status(404).json({ message: 'Reviewer not found.' });
    }

    const c = row.content || {};
    const content = {
      'Document': c.fileName || row.title || 'Untitled',
      'Summary': c.summary || '',
      'Key Concepts': c.keyConcepts || [],
      'Definitions': c.definitions || [],
      'Topic Summaries': c.topicSummaries || [],
      'Flashcards': c.flashcards || [],
      'AI Quiz': c.quizQuestions || [],
      'Difficulty Level': c.difficulty || 'Medium',
    };

    const outputPath = path.join(os.tmpdir(), `stempal-reviewer-${row.id}.pdf`);
    await pdfService.generatePDFReviewer(content, outputPath);

    const safeName = (c.fileName || row.title || 'reviewer').replace(/[^a-zA-Z0-9-_ ]/g, '').replace(/\s+/g, '_');
    res.download(outputPath, `${safeName || 'reviewer'}-AI-Reviewer.pdf`, () => {
      fs.unlink(outputPath, () => {});
    });
  } catch (error) {
    console.error('Download reviewer PDF error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to generate PDF.' });
  }
};

const generateFromText = async (req, res) => {
  try {
    const { title, content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Document content is required.' });
    }

    const aiResult = await geminiService.generateReviewerFromDocument(content);

    const reviewerContent = {
      source: 'scan',
      fileName: title || 'Scanned Document',
      originalText: content,
      ...aiResult,
    };

    const { data: row, error } = await supabase.from('generated_reviewers').insert({
      user_id: req.user.id,
      title: title || 'Scanned Document',
      topic: title || 'Scanned Document',
      reviewer_type: 'pdf',
      content: reviewerContent,
      created_at: new Date().toISOString()
    }).select().single();
    if (error) throw error;

    await awardXp(req.user.id, 25, 'Generated AI reviewer from scanned document');

    res.status(201).json({ message: 'Reviewer generated.', id: row.id, reviewer: mapReviewerRow(row) });
  } catch (error) {
    console.error('Generate reviewer from text error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to generate reviewer.' });
  }
};

const generateReviewer = async (req, res) => {
  try {
    const { topic, type } = req.body;
    if (!topic) return res.status(400).json({ message: 'Topic is required.' });

    const content = await aiService.generateReviewer(topic, type || 'basic');

    const reviewerContent = {
      source: 'topic',
      topic,
      ...content,
    };

    const { data: reviewer, error: insertError } = await supabase.from('generated_reviewers').insert({
      user_id: req.user.id,
      title: `Reviewer: ${topic}`,
      topic,
      reviewer_type: type || 'basic',
      content: reviewerContent,
      created_at: new Date().toISOString()
    }).select().single();
    if (insertError) throw insertError;

    await awardXp(req.user.id, 25, `Generated ${type || 'basic'} reviewer for ${topic}`);

    res.status(201).json({ message: 'Reviewer generated.', id: reviewer.id, content: reviewerContent });
  } catch (error) {
    console.error('Generate reviewer error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to generate reviewer.' });
  }
};

const getReviewers = async (req, res) => {
  try {
    const { data: rows, error } = await supabase
      .from('generated_reviewers')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;

    const items = (rows || []).map(data => {
      const c = data.content || {};
      const isPdf = data.reviewer_type === 'pdf';
      return {
        id: data.id,
        title: data.title,
        topic: data.topic,
        reviewer_type: data.reviewer_type,
        difficulty: isPdf ? c.difficulty : undefined,
        created_at: data.created_at,
        kind: isPdf ? 'pdf' : 'topic',
      };
    });

    res.json(items);
  } catch (error) {
    console.error('Get reviewers error:', error.message);
    res.status(500).json({ message: 'Server error.' });
  }
};

const getReviewer = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('generated_reviewers')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (error || !data || data.user_id !== req.user.id) {
      return res.status(404).json({ message: 'Reviewer not found.' });
    }
    if (data.reviewer_type === 'pdf') {
      return res.json(mapReviewerRow(data));
    }
    res.json({ ...data, kind: 'topic' });
  } catch (error) {
    console.error('Get reviewer error:', error.message);
    res.status(500).json({ message: 'Server error.' });
  }
};

const deleteReviewer = async (req, res) => {
  try {
    const { data: existing } = await supabase
      .from('generated_reviewers')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (!existing || existing.user_id !== req.user.id) {
      return res.status(404).json({ message: 'Reviewer not found.' });
    }
    if (existing.content?.filePath) {
      try {
        const { deleteFile } = require('../middleware/upload');
        await deleteFile(existing.content.filePath, 'reviewers');
      } catch (e) { console.warn('Storage delete failed:', e.message); }
    }
    await supabase.from('generated_reviewers').delete().eq('id', req.params.id);
    res.json({ message: 'Reviewer deleted.' });
  } catch (error) {
    console.error('Delete reviewer error:', error.message);
    res.status(500).json({ message: 'Server error.' });
  }
};

const generateFormulaSheet = async (req, res) => {
  try {
    const { topic } = req.body;
    if (!topic) return res.status(400).json({ message: 'Topic is required.' });
    const formulas = await aiService.generateFormulaSheet(topic);
    res.json({ formulas });
  } catch (error) {
    console.error('Generate formula sheet error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to generate formula sheet.' });
  }
};

const generateKeyTerms = async (req, res) => {
  try {
    const { topic } = req.body;
    if (!topic) return res.status(400).json({ message: 'Topic is required.' });
    const terms = await aiService.generateKeyTerms(topic);
    res.json({ terms });
  } catch (error) {
    console.error('Generate key terms error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to generate key terms.' });
  }
};

module.exports = {
  uploadReviewer,
  regenerateReviewer,
  downloadReviewerPDF,
  generateFromText,
  generateReviewer,
  getReviewers,
  getReviewer,
  deleteReviewer,
  generateFormulaSheet,
  generateKeyTerms
};
