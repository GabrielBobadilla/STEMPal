const supabase = require('../config/supabase');

const TABLES = [
  'quizzes',
  'generated_reviewers',
  'flashcards',
  'study_history',
  'xp_log',
];

const fetchForUser = async (table, userId) => {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from(table).select('*').eq('user_id', userId);
    if (error) {
      console.warn(`[data] Could not read ${table}:`, error.message);
      return [];
    }
    return data || [];
  } catch (error) {
    console.warn(`[data] Could not read ${table}:`, error.message);
    return [];
  }
};

const deleteForUser = async (table, userId) => {
  if (!supabase) return;
  try {
    const { error } = await supabase.from(table).delete().eq('user_id', userId);
    if (error) console.warn(`[data] Could not reset ${table}:`, error.message);
  } catch (error) {
    console.warn(`[data] Could not reset ${table}:`, error.message);
  }
};

const exportData = async (req, res) => {
  const userId = req.user.id;

  try {
    const profileResult = supabase
      ? await supabase.from('users').select('*').eq('id', userId).maybeSingle()
      : { data: null };
    const streakResult = supabase
      ? await supabase.from('streaks').select('*').eq('user_id', userId).limit(1).maybeSingle()
      : { data: null };

    const collections = {};
    for (const table of TABLES) {
      collections[table] = await fetchForUser(table, userId);
    }

    return res.json({
      exportedAt: new Date().toISOString(),
      profile: profileResult?.data || null,
      progress: {
        streak: streakResult?.data || null,
        xpLog: collections.xp_log,
      },
      quizzes: collections.quizzes,
      reviewers: collections.generated_reviewers,
      flashcards: collections.flashcards,
      studyHistory: collections.study_history,
    });
  } catch (error) {
    console.error('Export data error:', error);
    return res.status(500).json({ message: 'Could not export data.' });
  }
};

const resetProgress = async (req, res) => {
  const userId = req.user.id;

  try {
    await deleteForUser('quizzes', userId);
    await deleteForUser('xp_log', userId);

    if (supabase) {
      await supabase.from('users').update({
        total_xp: 0,
        level: 'Beginner',
        updated_at: new Date().toISOString(),
      }).eq('id', userId);

      await supabase.from('streaks').update({
        current_streak: 0,
        longest_streak: 0,
        last_active_date: null,
      }).eq('user_id', userId);
    }

    return res.json({ message: 'Progress reset.' });
  } catch (error) {
    console.error('Reset progress error:', error);
    return res.status(500).json({ message: 'Could not reset progress.' });
  }
};

module.exports = { exportData, resetProgress };
