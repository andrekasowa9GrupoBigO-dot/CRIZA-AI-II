-- Clinical Cases Simulation Schema (CRIZA AI)
-- Mirrors the persistent clinical engine entities for PostgreSQL compatibility.

CREATE TABLE IF NOT EXISTS clinical_cases (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  specialty TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Iniciante', 'Intermédio', 'Avançado')),
  estimated_minutes INTEGER NOT NULL DEFAULT 15,
  challenge_minutes INTEGER NOT NULL DEFAULT 20,
  summary TEXT NOT NULL,
  patient_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluation_weights JSONB NOT NULL DEFAULT '{"anamnesis":15,"physicalExam":15,"examSelection":15,"clinicalReasoning":25,"diagnosis":20,"treatmentPlan":10}'::jsonb,
  clinical_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clinical_case_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id TEXT NOT NULL REFERENCES clinical_cases(id) ON DELETE CASCADE,
  stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 8),
  stage_key TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(case_id, stage_number)
);

CREATE TABLE IF NOT EXISTS clinical_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  case_id TEXT NOT NULL REFERENCES clinical_cases(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('study', 'simulation', 'challenge')),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('not_started', 'in_progress', 'completed')),
  current_stage INTEGER NOT NULL DEFAULT 1 CHECK (current_stage BETWEEN 1 AND 8),
  unlocked_stage INTEGER NOT NULL DEFAULT 1 CHECK (unlocked_stage BETWEEN 1 AND 8),
  revealed_anamnesis JSONB NOT NULL DEFAULT '[]'::jsonb,
  revealed_physical JSONB NOT NULL DEFAULT '[]'::jsonb,
  vitals_requested BOOLEAN NOT NULL DEFAULT FALSE,
  timer_total_seconds INTEGER NOT NULL DEFAULT 0,
  timer_remaining_seconds INTEGER NOT NULL DEFAULT 0,
  timer_paused BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS clinical_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES clinical_sessions(id) ON DELETE CASCADE,
  stage_number INTEGER NOT NULL,
  response_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clinical_exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES clinical_sessions(id) ON DELETE CASCADE,
  exam_id TEXT NOT NULL,
  exam_name TEXT NOT NULL,
  cost INTEGER NOT NULL DEFAULT 0,
  appropriateness TEXT NOT NULL,
  ordered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(session_id, exam_id)
);

CREATE TABLE IF NOT EXISTS clinical_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES clinical_sessions(id) ON DELETE CASCADE,
  overall_score INTEGER NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
  pillar_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  performance_tier TEXT,
  correct_decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  incorrect_decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  missed_essential_exams JSONB NOT NULL DEFAULT '[]'::jsonb,
  unnecessary_exams JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clinical_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES clinical_sessions(id) ON DELETE CASCADE,
  agent_id TEXT NOT NULL,
  stage_number INTEGER,
  feedback_type TEXT NOT NULL,
  content TEXT NOT NULL,
  study_recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clinical_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  case_id TEXT NOT NULL REFERENCES clinical_cases(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, case_id)
);
