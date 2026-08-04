-- Supabase Migration: AI-powered PDF reviewer table
-- Run this in the Supabase SQL Editor

-- Reviewers (AI-generated from uploaded PDFs)
CREATE TABLE IF NOT EXISTS reviewers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT,
  file_size INTEGER,
  file_hash TEXT,
  original_text TEXT,
  summary TEXT,
  key_concepts JSONB DEFAULT '[]',
  definitions JSONB DEFAULT '[]',
  topic_summaries JSONB DEFAULT '[]',
  flashcards JSONB DEFAULT '[]',
  quiz_questions JSONB DEFAULT '[]',
  difficulty TEXT DEFAULT 'Medium',
  content JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE reviewers ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "own reviewers table" ON reviewers FOR ALL USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_reviewers_user ON reviewers(user_id);
CREATE INDEX IF NOT EXISTS idx_reviewers_hash ON reviewers(user_id, file_hash);
