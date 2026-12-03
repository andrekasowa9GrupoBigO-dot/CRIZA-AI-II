-- CRIZA Initial Seeds
-- Executar após 001_initial_schema.sql e 002_knowledge_pgvector.sql

-- 1. Catálogo dos 12 Agentes Médicos Especializados
INSERT INTO agents (slug, name, specialty, description, status, mvp)
VALUES
  ('master-agent', 'Master Agent', 'Orquestração', 'Encaminha intenções para os agentes especializados e valida respostas.', 'active', true),
  ('medical-tutor', 'Medical Tutor', 'Ensino médico', 'Apoia estudo clínico, tutoria socrática e explicação de conceitos.', 'active', true),
  ('medical-research', 'Medical Research', 'Investigação científica', 'Pesquisa, síntese e citações de literatura médica estruturada.', 'active', true),
  ('anatomy-physiology', 'Anatomy & Physiology', 'Anatomia e fisiologia', 'Modelos anatómicos, relações estruturais e exploração 3D.', 'active', true),
  ('clinical-diagnosis', 'Clinical Diagnosis', 'Diagnóstico clínico', 'Organização de raciocínio clínico educativo e diagnósticos diferenciais.', 'active', false),
  ('radiology', 'Radiology Assistant', 'Radiologia', 'Análise educativa de modalidades de imagem (RX, TC, RM).', 'active', false),
  ('pharmacology', 'Pharmacology Expert', 'Farmacologia', 'Mecanismos de ação, interações medicamentosas e posologia teórica.', 'active', false),
  ('nursing', 'Nursing Mentor', 'Enfermagem', 'Apoio educativo a práticas, cuidados intensivos e protocolos de enfermagem.', 'active', false),
  ('genetics', 'Genetics Specialist', 'Genética médica', 'Padrões hereditários, citogenética e bases moleculares de patologias.', 'active', false),
  ('emergency', 'Emergency Medicine', 'Medicina de emergência', 'Priorização clínica educativa, triagem e protocolos em cenários agudos.', 'active', false),
  ('surgery', 'Surgery Assistant', 'Cirurgia', 'Apoio à anatomia cirúrgica, técnicas operatórias e cuidados perioperatórios.', 'active', false),
  ('public-health', 'Public Health Analyst', 'Saúde pública', 'Epidemiologia, vigilância epidemiológica e políticas de saúde comunitária.', 'active', false)
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  specialty = EXCLUDED.specialty,
  description = EXCLUDED.description,
  status = EXCLUDED.status,
  mvp = EXCLUDED.mvp;

-- 2. Utilizador Demo / Administrador Académico
INSERT INTO users (id, email, password_hash, display_name, is_active)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'estudante@criza.med', NULL, 'Dr(a). Estudante CRIZA', true)
ON CONFLICT (email) DO NOTHING;

INSERT INTO user_profiles (user_id, role, institution, specialty, preferences)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'student', 'Faculdade de Ciências da Saúde', 'Medicina Geral e Cirurgia', '{"theme": "dark", "preferred_agent": "medical-tutor", "voice_rate": 1.0}'::jsonb)
ON CONFLICT (user_id) DO NOTHING;

-- 3. Progresso Académico Inicial
INSERT INTO learning_progress (user_id, module_slug, progress, completed_at)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'anatomia-cardiovascular', 60, NULL),
  ('a0000000-0000-0000-0000-000000000001', 'fisiologia-respiratoria', 40, NULL),
  ('a0000000-0000-0000-0000-000000000001', 'farmacologia-antimicrobianos', 25, NULL),
  ('a0000000-0000-0000-0000-000000000001', 'semiologia-medica', 80, NULL)
ON CONFLICT (user_id, module_slug) DO NOTHING;

-- 4. Fonte de Conhecimento Inicial
INSERT INTO sources (id, name, source_type, uri, metadata)
VALUES
  ('b0000000-0000-0000-0000-000000000001', 'Biblioteca Médica CRIZA (Padrão)', 'guideline', 'internal://storage/knowledge', '{"description": "Documentos e diretrizes clínicas carregados localmente"}'::jsonb)
ON CONFLICT (id) DO NOTHING;
