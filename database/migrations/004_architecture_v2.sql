-- CRIZA AI architecture v2. Apply after migrations 001, 002 and 003.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS conversation_sessions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 external_session_id VARCHAR(255) UNIQUE NOT NULL,
 user_id UUID NULL, title TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS conversation_messages (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 session_id UUID NOT NULL REFERENCES conversation_sessions(id) ON DELETE CASCADE,
 role VARCHAR(20) NOT NULL,
 agent_name VARCHAR(100), content TEXT NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CONSTRAINT ck_conversation_messages_role CHECK (role IN ('user','assistant','system','agent'))
);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_session_created ON conversation_messages(session_id, created_at);

-- Migration 002 already created this table with document_id, chunk_index, page,
-- text and VECTOR(768). Extend it instead of creating a conflicting duplicate.
ALTER TABLE knowledge_chunks ADD COLUMN IF NOT EXISTS agent_name VARCHAR(100) NOT NULL DEFAULT 'global';
ALTER TABLE knowledge_chunks ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_agent ON knowledge_chunks(agent_name);

CREATE TABLE IF NOT EXISTS agent_feedback (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 session_id UUID REFERENCES conversation_sessions(id) ON DELETE SET NULL,
 agent_name VARCHAR(100) NOT NULL, user_query TEXT NOT NULL,
 agent_response TEXT NOT NULL, corrected_response TEXT,
 rating SMALLINT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CONSTRAINT ck_agent_feedback_rating CHECK (rating IN (-1,1))
);
CREATE INDEX IF NOT EXISTS idx_agent_feedback_agent_created ON agent_feedback(agent_name, created_at DESC);
