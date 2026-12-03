-- CRIZA AI — Schema do Motor RAG e Aprendizagem Contínua
-- PostgreSQL + pgvector. Executar uma vez na base de dados configurada em DATABASE_URL.

CREATE EXTENSION IF NOT EXISTS vector;

-- Base de conhecimento por agente (tutor, research, anatomy, global)
CREATE TABLE IF NOT EXISTS knowledge_chunks (
    id SERIAL PRIMARY KEY,
    agent_name VARCHAR(64) NOT NULL DEFAULT 'global',
    source_title TEXT NOT NULL,
    content TEXT NOT NULL,
    embedding VECTOR(768) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_agent
    ON knowledge_chunks (agent_name);

-- Feedback e aprendizagem contínua (few-shot dinâmico)
CREATE TABLE IF NOT EXISTS agent_feedback (
    id SERIAL PRIMARY KEY,
    session_id VARCHAR(128) NOT NULL,
    agent_name VARCHAR(64) NOT NULL,
    user_query TEXT NOT NULL,
    agent_response TEXT NOT NULL,
    corrected_response TEXT NULL,
    rating INT NOT NULL,
    query_embedding VECTOR(768) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_feedback_agent
    ON agent_feedback (agent_name);

CREATE INDEX IF NOT EXISTS idx_agent_feedback_rating
    ON agent_feedback (agent_name, rating);
