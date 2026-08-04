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

const mapReviewerRow = (row) => ({
  id: row.id,
  fileName: row.file_name,
  fileSize: row.file_size,
  uploadedDate: row.created_at,
  originalText: row.original_text,
  summary: row.summary,
  keyConcepts: row.key_concepts || [],
  definitions: row.definitions || [],
  topicSummaries: row.topic_summaries || [],
  flashcards: row.flashcards || [],
  quizQuestions: row.quiz_questions || [],
  difficulty: row.difficulty || 'Medium',
  content: row.content,
});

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
      .from('reviewers')
      .select('*')
      .eq('user_id', req.user.id)
      .eq('file_hash', fileHash)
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

    const originalText = await pdfService.extractText(req.file.buffer);

    const aiResult = await geminiService.generateReviewerFromDocument(originalText);

    const { data: row, error: insertError } = await supabase.from('reviewers').insert({
      user_id: req.user.id,
      file_name: fileName,
      file_path: filePath,
      file_size: req.file.size,
      file_hash: fileHash,
      original_text: originalText,
      summary: aiResult.summary,
      key_concepts: aiResult.keyConcepts,
      definitions: aiResult.definitions,
      topic_summaries: aiResult.topicSummaries,
      flashcards: aiResult.flashcards,
      quiz_questions: aiResult.quizQuestions,
      difficulty: aiResult.difficulty,
      content: aiResult,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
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
    const { data: row } = await supabase.from('reviewers').select('*').eq('id', req.params.id).single();
    if (!row || row.user_id !== req.user.id) {
      return res.status(404).json({ message: 'Reviewer not found.' });
    }
    if (!row.original_text) {
      return res.status(400).json({ message: 'No extracted text available to regenerate from.' });
    }

    const aiResult = await geminiService.generateReviewerFromDocument(row.original_text);

    const { data: updated, error } = await supabase.from('reviewers').update({
      summary: aiResult.summary,
      key_concepts: aiResult.keyConcepts,
      definitions: aiResult.definitions,
      topic_summaries: aiResult.topicSummaries,
      flashcards: aiResult.flashcards,
      quiz_questions: aiResult.quizQuestions,
      difficulty: aiResult.difficulty,
      content: aiResult,
      updated_at: new Date().toISOString()
    }).eq('id', row.id).select().single();
    if (error) throw error;

    await awardXp(req.user.id, 10, `Regenerated AI reviewer for ${row.file_name}`);

    res.json({ message: 'Reviewer regenerated.', id: updated.id, reviewer: mapReviewerRow(updated) });
  } catch (error) {
    console.error('Regenerate reviewer error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to regenerate reviewer.' });
  }
};

const downloadReviewerPDF = async (req, res) => {
  try {
    const { data: row } = await supabase.from('reviewers').select('*').eq('id', req.params.id).single();
    if (!row || row.user_id !== req.user.id) {
      return res.status(404).json({ message: 'Reviewer not found.' });
    }

    const reviewer = mapReviewerRow(row);
    const content = {
      'Document': reviewer.fileName || 'Untitled',
      'Summary': reviewer.summary,
      'Key Concepts': reviewer.keyConcepts,
      'Definitions': reviewer.definitions,
      'Topic Summaries': reviewer.topicSummaries,
      'Flashcards': reviewer.flashcards,
      'AI Quiz': reviewer.quizQuestions,
      'Difficulty Level': reviewer.difficulty,
    };

    const outputPath = path.join(os.tmpdir(), `stempal-reviewer-${row.id}.pdf`);
    await pdfService.generatePDFReviewer(content, outputPath);

    const safeName = (reviewer.fileName || 'reviewer').replace(/[^a-zA-Z0-9-_ ]/g, '').replace(/\s+/g, '_');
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

    const { data: row, error } = await supabase.from('reviewers').insert({
      user_id: req.user.id,
      file_name: title || 'Scanned Document',
      original_text: content,
      summary: aiResult.summary,
      key_concepts: aiResult.keyConcepts,
      definitions: aiResult.definitions,
      topic_summaries: aiResult.topicSummaries,
      flashcards: aiResult.flashcards,
      quiz_questions: aiResult.quizQuestions,
      difficulty: aiResult.difficulty,
      content: aiResult,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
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

    const { data: reviewer, error: insertError } = await supabase.from('generated_reviewers').insert({
      user_id: req.user.id,
      title: `Reviewer: ${topic}`,
      topic,
      reviewer_type: type || 'basic',
      content,
      created_at: new Date().toISOString()
    }).select().single();
    if (insertError) throw insertError;

    await awardXp(req.user.id, 25, `Generated ${type || 'basic'} reviewer for ${topic}`);

    res.status(201).json({ message: 'Reviewer generated.', id: reviewer.id, content });
  } catch (error) {
    console.error('Generate reviewer error:', error.message);
    res.status(500).json({ message: error.message || 'Failed to generate reviewer.' });
  }
};

const getReviewers = async (req, res) => {
  try {
    const [topicRes, pdfRes] = await Promise.all([
      supabase
        .from('generated_reviewers')
        .select('id, title, topic, reviewer_type, created_at')
        .eq('user_id', req.user.id),
      supabase
        .from('reviewers')
        .select('id, file_name, difficulty, created_at')
        .eq('user_id', req.user.id)
    ]);

    const topicItems = (topicRes.data || []).map(data => ({
      id: data.id,
      title: data.title,
      topic: data.topic,
      reviewer_type: data.reviewer_type,
      created_at: data.created_at,
      kind: 'topic'
    }));

    const pdfItems = (pdfRes.data || []).map(data => ({
      id: data.id,
      title: data.file_name,
      topic: data.file_name,
      reviewer_type: 'pdf',
      reviewer_type_label: 'PDF',
      difficulty: data.difficulty,
      created_at: data.created_at,
      kind: 'pdf'
    }));

    const merged = [...pdfItems, ...topicItems].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );

    res.json(merged);
  } catch (error) {
    console.error('Get reviewers error:', error.message);
    res.status(500).json({ message: 'Server error.' });
  }
};

const getReviewer = async (req, res) => {
  try {
    const { data: pdfRow } = await supabase
      .from('reviewers')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();

    if (pdfRow && pdfRow.user_id === req.user.id) {
      return res.json(mapReviewerRow(pdfRow));
    }

    const { data, error } = await supabase
      .from('generated_reviewers')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (error || !data || data.user_id !== req.user.id) {
      return res.status(404).json({ message: 'Reviewer not found.' });
    }
    res.json({ ...data, kind: 'topic' });
  } catch (error) {
    console.error('Get reviewer error:', error.message);
    res.status(500).json({ message: 'Server error.' });
  }
};

const deleteReviewer = async (req, res) => {
  try {
    const { data: pdfRow } = await supabase
      .from('reviewers')
      .select('user_id, file_path')
      .eq('id', req.params.id)
      .maybeSingle();

    if (pdfRow && pdfRow.user_id === req.user.id) {
      if (pdfRow.file_path) {
        try {
          const { deleteFile } = require('../middleware/upload');
          await deleteFile(pdfRow.file_path, 'reviewers');
        } catch (e) { console.warn('Storage delete failed:', e.message); }
      }
      await supabase.from('reviewers').delete().eq('id', req.params.id);
      return res.json({ message: 'Reviewer deleted.' });
    }

    const { data: existing } = await supabase
      .from('generated_reviewers')
      .select('user_id')
      .eq('id', req.params.id)
      .single();
    if (!existing || existing.user_id !== req.user.id) {
      return res.status(404).json({ message: 'Reviewer not found.' });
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
