import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import express from 'express';
import multer from 'multer';
import { WebSocketServer } from 'ws';

const require = createRequire(import.meta.url);

import { AGENTS_CATALOG, runMultiAgent, runSimpleChat } from './server/agents.js';
import { memoryService } from './server/memory.js';
import { modelGateway } from './server/modelGateway.js';
import { ACTIVE_AGENT_NAMES, extractPdfText, ragService } from './server/rag.js';
import { clinicalService } from './server/clinicalService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = IS_PROD
  ? (Number(process.env.PORT) || 3000)
  : (Number(process.env.DEFAULT_APP_PORT) || 3000);
const HOST = '0.0.0.0';

const DATA_DIR = path.resolve(__dirname, 'data');
const VOICES_DIR = path.join(DATA_DIR, 'voices');
const VOICE_PROFILES_FILE = path.join(VOICES_DIR, 'profiles.json');
const STUDENT_PROFILES_FILE = path.join(DATA_DIR, 'student_profiles.json');
fs.mkdirSync(VOICES_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 40 * 1024 * 1024 },
});

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Simple in-memory stores for auth/progress/video jobs
const chatMemory = new Map();
const videoJobs = new Map();
const usersByToken = new Map();
const usersByEmail = new Map();
const VALID_AGENTS = new Set(ACTIVE_AGENT_NAMES);

function loadVoiceProfiles() {
  if (!fs.existsSync(VOICE_PROFILES_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(VOICE_PROFILES_FILE, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveVoiceProfiles(profiles) {
  fs.mkdirSync(VOICES_DIR, { recursive: true });
  fs.writeFileSync(VOICE_PROFILES_FILE, JSON.stringify(profiles, null, 2), 'utf-8');
}

function loadStudentProfiles() {
  if (!fs.existsSync(STUDENT_PROFILES_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(STUDENT_PROFILES_FILE, 'utf-8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function saveStudentProfiles(profiles) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STUDENT_PROFILES_FILE, JSON.stringify(profiles, null, 2), 'utf-8');
}

function validateTrainingAgent(agentName) {
  const agent = String(agentName || 'global').trim().toLowerCase() || 'global';
  if (!VALID_AGENTS.has(agent)) {
    const err = new Error(`Agente inválido. Use um de: ${[...VALID_AGENTS].sort().join(', ')}.`);
    err.status = 400;
    throw err;
  }
  return agent;
}

// ---------------------------------------------------------------------------
// Health & Agents
// ---------------------------------------------------------------------------
app.get('/api/health', async (_req, res) => {
  const model = await modelGateway.healthCheck();
  res.json({
    status: 'ok',
    app: process.env.APP_NAME || 'CRIZA',
    version: process.env.APP_VERSION || '0.1.0',
    environment: process.env.ENVIRONMENT || (IS_PROD ? 'production' : 'development'),
    model,
  });
});

app.get('/api/agents', (_req, res) => {
  res.json(AGENTS_CATALOG);
});

// ---------------------------------------------------------------------------
// Multi-Agent Orchestrator
// ---------------------------------------------------------------------------
app.post('/api/agents/ask', async (req, res) => {
  try {
    const query = String(req.body?.query || '').trim();
    if (!query) return res.status(400).json({ detail: 'A consulta não pode estar vazia.' });
    const sessionId = req.body?.session_id || crypto.randomUUID();
    const targetAgent = req.body?.target_agent || null;
    const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};

    const result = await runMultiAgent({ query, sessionId, targetAgent, context });
    res.json(result);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro interno no orquestrador.' });
  }
});

app.get('/api/agents/history/:sessionId', (req, res) => {
  const sessionId = req.params.sessionId || 'default';
  const limit = Number(req.query.limit) || 20;
  res.json({
    session_id: sessionId,
    messages: memoryService.getHistory(sessionId, limit),
  });
});

app.delete('/api/agents/history/:sessionId', (req, res) => {
  const sessionId = req.params.sessionId || 'default';
  res.json({
    session_id: sessionId,
    status: 'cleared',
    removed: memoryService.clearHistory(sessionId),
  });
});

// ---------------------------------------------------------------------------
// Chat & Multimodal Vision
// ---------------------------------------------------------------------------
app.post('/api/chat/message', async (req, res) => {
  try {
    const conversationId = String(req.body?.conversation_id || 'default');
    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ detail: 'Mensagem vazia.' });

    const reqHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const stored = chatMemory.get(conversationId) || [];
    const sourceHistory = reqHistory.length ? reqHistory : stored;
    const history = sourceHistory
      .filter((item) => (item?.role === 'user' || item?.role === 'assistant') && item?.content)
      .map((item) => ({ role: item.role, content: String(item.content) }))
      .slice(-12);

    const studentProfile = req.body?.student_profile && typeof req.body.student_profile === 'object'
      ? req.body.student_profile
      : null;
    const systemInstruction = typeof req.body?.system_instruction === 'string'
      ? req.body.system_instruction.trim()
      : null;
    const anatomyContext = req.body?.anatomy_context && (typeof req.body.anatomy_context === 'object' || typeof req.body.anatomy_context === 'string')
      ? req.body.anatomy_context
      : null;
    const agentName = typeof req.body?.agent_name === 'string' && req.body.agent_name.trim()
      ? req.body.agent_name.trim()
      : null;

    const result = await runSimpleChat({
      conversationId,
      message,
      history,
      studentProfile,
      systemInstruction,
      anatomyContext,
      agentName,
    });

    const next = [...history, { role: 'user', content: message }, { role: 'assistant', content: result.response }].slice(-20);
    chatMemory.set(conversationId, next);
    res.json(result);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro no chat.' });
  }
});

app.post('/api/chat/vision', upload.single('image'), async (req, res) => {
  try {
    const image = req.file;
    const message = String(req.body?.message || '').trim();
    const conversationId = String(req.body?.conversation_id || 'default');
    const communicationStyle = String(req.body?.communication_style || 'didactic');

    if (!image) return res.status(400).json({ detail: 'Envie uma imagem.' });
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!allowedMimes.has(image.mimetype)) {
      return res.status(415).json({ detail: 'Formato de imagem não suportado. Use JPEG, PNG ou WebP.' });
    }
    if (image.size > 8 * 1024 * 1024) {
      return res.status(413).json({ detail: 'A imagem excede o limite máximo de 8 MB.' });
    }

    const imageBase64 = image.buffer.toString('base64');
    const userMessage =
      'Faça uma análise visual educativa e académica desta imagem médica. ' +
      'A imagem pode ser uma lâmina histológica, diagrama anatómico, esquema fisiológico ou ilustração científica. ' +
      `Mensagem do utilizador: ${message}`;
    const systemInstruction =
      'És o CRIZA, assistente de anatomia, fisiologia e tutoria médica. Realiza uma análise visual educativa e académica em Português. ' +
      'Descreva estruturas observáveis, relações anatómicas ou fisiológicas e possíveis conceitos de estudo com cuidado científico. ' +
      'Não faça diagnóstico, não emita laudo médico e não apresente certezas clínicas sobre um caso real. ' +
      `Adapte o tom ao estilo: ${communicationStyle}.`;

    const reply = await modelGateway.generateWithImage({
      prompt: userMessage,
      imageBase64,
      mimeType: image.mimetype,
      systemInstruction,
    });

    const stored = chatMemory.get(conversationId) || [];
    chatMemory.set(
      conversationId,
      [...stored, { role: 'user', content: message }, { role: 'assistant', content: reply }].slice(-20)
    );

    const disclaimer = 'Esta análise é exclusivamente educativa e não substitui diagnóstico clínico ou laudo médico.';
    res.json({
      conversation_id: conversationId,
      response: reply,
      metadata: {
        sources: ['Análise multimodal Gemini', 'CRIZA — Anatomia e Fisiologia'],
        limitations: disclaimer,
        disclaimer,
        routed_agent: 'Anatomia e Fisiologia',
        agent_id: 'anatomy-physiology',
        agent_name: 'Anatomia e Fisiologia',
        provider: modelGateway.resolveProvider(),
      },
    });
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro na análise visual.' });
  }
});

app.post('/api/chat/multipart-vision', upload.array('files', 5), async (req, res) => {
  try {
    const conversationId = String(req.body?.conversation_id || 'default');
    const message = String(req.body?.message || '').trim();
    const files = req.files || [];
    let reply = '';
    if (files.length && files[0].mimetype?.startsWith('image/')) {
      reply = await modelGateway.generateWithImage({
        prompt: message || 'Analisa esta imagem médica de forma educativa.',
        imageBase64: files[0].buffer.toString('base64'),
        mimeType: files[0].mimetype,
        systemInstruction: 'És o CRIZA, assistente de estudo médico em Português de Portugal. Análise exclusivamente educativa.',
      });
    } else {
      const chat = await runSimpleChat({ conversationId, message, forceAnatomy: true });
      reply = chat.response;
    }
    const disclaimer = 'Esta análise é exclusivamente educativa e não substitui diagnóstico clínico.';
    res.json({
      conversation_id: conversationId,
      response: reply,
      sources: ['CRIZA — Visão Multimodal'],
      limitations: disclaimer,
      disclaimer,
      routed_agent: 'Anatomia e Fisiologia',
      agent_id: 'anatomy-physiology',
      agent_name: 'Anatomia e Fisiologia',
      provider: modelGateway.resolveProvider(),
    });
  } catch (err) {
    res.status(500).json({ detail: err?.message || 'Erro no pedido multimodal.' });
  }
});

// ---------------------------------------------------------------------------
// Training & RAG
// ---------------------------------------------------------------------------
app.get('/api/training/stats', (_req, res) => {
  try {
    res.json(ragService.getTrainingStats());
  } catch (err) {
    res.status(500).json({ detail: `Falha ao obter estatísticas: ${err?.message}` });
  }
});

app.post('/api/training/ingest-text', (req, res) => {
  try {
    const agent = validateTrainingAgent(req.body?.agent_name);
    const sourceTitle = String(req.body?.source_title || '').trim();
    const content = String(req.body?.content || '').trim();
    if (!sourceTitle || !content) {
      return res.status(400).json({ detail: 'Indique o título da fonte e o conteúdo.' });
    }
    const chunks = ragService.ingestText(agent, sourceTitle, content);
    res.json({
      status: 'ingested',
      agent_name: agent,
      source_title: sourceTitle,
      chunks,
    });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err?.message || 'Falha na ingestão de texto.' });
  }
});

app.post('/api/training/ingest-pdf', upload.single('file'), async (req, res) => {
  try {
    const agent = validateTrainingAgent(req.body?.agent_name);
    const file = req.file;
    if (!file) return res.status(400).json({ detail: 'Envie um ficheiro PDF.' });
    const filename = file.originalname || 'documento.pdf';
    if (!filename.toLowerCase().endsWith('.pdf')) {
      return res.status(400).json({ detail: 'Envie um ficheiro PDF.' });
    }
    if (!file.buffer?.length) {
      return res.status(400).json({ detail: 'O ficheiro PDF está vazio.' });
    }

    const text = await extractPdfText(file.buffer);
    if (!text) {
      return res.status(400).json({ detail: 'O PDF não contém texto extraível.' });
    }
    const title = String(req.body?.source_title || filename).trim() || filename;
    const chunks = ragService.ingestText(agent, title, text);
    res.json({
      status: 'ingested',
      agent_name: agent,
      source_title: title,
      chunks,
      filename,
    });
  } catch (err) {
    res.status(err.status || 500).json({ detail: `Falha na ingestão do PDF: ${err?.message}` });
  }
});

app.post('/api/training/feedback', (req, res) => {
  try {
    const agent = validateTrainingAgent(req.body?.agent_name);
    const rating = Number(req.body?.rating);
    if (rating !== 1 && rating !== -1) {
      return res.status(400).json({ detail: 'rating deve ser 1 (positivo) ou -1 (negativo)' });
    }
    const feedbackId = ragService.saveFeedback({
      sessionId: req.body?.session_id || 'default',
      agentName: agent,
      userQuery: String(req.body?.user_query || ''),
      agentResponse: String(req.body?.agent_response || ''),
      rating,
      correctedResponse: req.body?.corrected_response || null,
    });
    res.json({ status: 'saved', feedback_id: feedbackId, agent_name: agent });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err?.message || 'Falha ao guardar feedback.' });
  }
});

app.get('/api/training/documents', (req, res) => {
  try {
    const agent = req.query.agent_name ? validateTrainingAgent(req.query.agent_name) : null;
    const documents = ragService.listDocuments(agent);
    res.json({ documents, total: documents.length });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err?.message || 'Falha ao listar documentos.' });
  }
});

app.delete('/api/training/documents', (req, res) => {
  try {
    const title = String(req.query.source_title || '').trim();
    if (!title) return res.status(400).json({ detail: 'Indique o título do documento.' });
    const agent = req.query.agent_name ? validateTrainingAgent(req.query.agent_name) : null;
    const removed = ragService.deleteDocument(title, agent);
    res.json({
      status: 'deleted',
      source_title: title,
      agent_name: agent || 'all',
      removed_chunks: removed,
    });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err?.message || 'Falha ao remover documento.' });
  }
});

// ---------------------------------------------------------------------------
// Knowledge Library (/api/knowledge/*)
// ---------------------------------------------------------------------------
app.post('/api/knowledge/upload', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file || !file.buffer?.length) {
      return res.status(400).json({ detail: 'O ficheiro está vazio.' });
    }
    const document = await ragService.indexKnowledgeDocument({
      filename: file.originalname || 'documento',
      buffer: file.buffer,
      title: req.body?.title || null,
      category: req.body?.category || 'Clínica',
      mimeType: file.mimetype,
    });
    res.json({ status: 'indexed', document });
  } catch (err) {
    res.status(400).json({ detail: err?.message || 'Falha ao indexar documento.' });
  }
});

app.get('/api/knowledge/documents', (_req, res) => {
  res.json({ documents: ragService.listKnowledgeDocuments() });
});

app.delete('/api/knowledge/documents/:docId', (req, res) => {
  if (!ragService.deleteKnowledgeDocument(req.params.docId)) {
    return res.status(404).json({ detail: 'Documento não encontrado.' });
  }
  res.json({ status: 'deleted', doc_id: req.params.docId });
});

app.post('/api/knowledge/search', (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) return res.status(400).json({ detail: 'Indique uma pesquisa.' });
  const topK = Number(req.body?.top_k) || 4;
  res.json({ query, results: ragService.searchKnowledgeLibrary(query, topK) });
});

// ---------------------------------------------------------------------------
// Voice Gateway
// ---------------------------------------------------------------------------
app.get('/api/voice/status', (_req, res) => {
  const provider = (process.env.VOICE_CLONE_PROVIDER || 'none').trim();
  const configured =
    (provider === 'fish_audio' && Boolean(process.env.FISH_AUDIO_API_KEY)) ||
    (provider === 'elevenlabs' && Boolean(process.env.ELEVENLABS_API_KEY));
  res.json({
    web_speech: { recognition: true, speech_synthesis: true, wake_word: true },
    cloning: {
      provider,
      configured,
      fallback: 'browser_speech_synthesis',
    },
  });
});

app.post('/api/voice/clone-profile', upload.single('audio_file'), (req, res) => {
  const consentConfirmed = String(req.body?.consent_confirmed).toLowerCase() === 'true';
  if (!consentConfirmed) {
    return res.status(400).json({ detail: 'Consentimento explícito do titular da voz é obrigatório.' });
  }
  const name = String(req.body?.name || '').trim() || 'Perfil de Voz';
  const manualVoiceId = String(req.body?.manual_voice_id || '').trim() || null;
  const profileId = crypto.randomUUID();
  const provider = (process.env.VOICE_CLONE_PROVIDER || 'none').trim();

  let profile;
  if (manualVoiceId) {
    profile = {
      id: profileId,
      name,
      filename: null,
      content_type: null,
      bytes: 0,
      consent_confirmed: true,
      accent: 'Angolan Portuguese',
      provider,
      remote_voice_id: manualVoiceId,
      status: 'ready',
      provider_message: 'Voice ID manual registado diretamente.',
    };
  } else {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ detail: 'Envie uma amostra de áudio ou forneça manual_voice_id.' });
    }
    const ext = path.extname(file.originalname || 'voice.wav').toLowerCase();
    if (!['.wav', '.mp3', '.webm', '.ogg', '.m4a'].includes(ext)) {
      return res.status(400).json({ detail: 'Formato inválido. Utilize WAV, MP3, WebM, OGG ou M4A.' });
    }
    if (file.buffer.length < 1024) {
      return res.status(400).json({ detail: 'A amostra vocal é demasiado pequena.' });
    }
    const storedName = `${profileId}${ext}`;
    fs.writeFileSync(path.join(VOICES_DIR, storedName), file.buffer);
    profile = {
      id: profileId,
      name,
      filename: storedName,
      content_type: file.mimetype,
      bytes: file.buffer.length,
      consent_confirmed: true,
      accent: 'Angolan Portuguese',
      provider,
      remote_voice_id: null,
      status: 'awaiting-provider-key',
      provider_message: 'VOICE_PROVIDER_NOT_CONFIGURED: configure a chave ElevenLabs ou Fish Audio.',
    };
  }

  const profiles = loadVoiceProfiles();
  profiles.push(profile);
  saveVoiceProfiles(profiles);
  res.status(201).json({ profile, fallback: 'browser_speech_synthesis' });
});

app.get('/api/voice/profiles', (_req, res) => {
  const profiles = loadVoiceProfiles().map(({ filename, ...rest }) => rest);
  res.json({ profiles });
});

app.post('/api/voice/transcribe', upload.single('audio'), (req, res) => {
  const bytes = req.file?.buffer?.length || 0;
  res.json({
    status: 'accepted',
    filename: req.file?.originalname || 'audio',
    bytes_received: bytes,
    transcript: '',
    engine: 'web_speech',
    implemented: false,
  });
});

app.post('/api/voice/synthesize', async (req, res) => {
  const profileId = req.body?.profile_id;
  const text = String(req.body?.text || '');
  const profile = loadVoiceProfiles().find((p) => p.id === profileId);
  if (!profile) return res.status(404).json({ detail: 'Perfil de voz não encontrado.' });

  const voiceId = profile.remote_voice_id;
  const provider = profile.provider;

  if (voiceId && provider === 'elevenlabs' && process.env.ELEVENLABS_API_KEY) {
    try {
      const baseUrl = (process.env.ELEVENLABS_API_URL || 'https://api.elevenlabs.io/v1').replace(/\/+$/, '');
      const resp = await fetch(`${baseUrl}/text-to-speech/${voiceId}`, {
        method: 'POST',
        headers: {
          'xi-api-key': process.env.ELEVENLABS_API_KEY,
          Accept: 'audio/mpeg',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability: 0.55, similarity_boost: 0.75 },
        }),
      });
      if (resp.ok) {
        const arr = Buffer.from(await resp.arrayBuffer());
        res.setHeader('Content-Type', 'audio/mpeg');
        return res.send(arr);
      }
    } catch {
      // fall through to 503 fallback
    }
  }

  return res.status(503).json({
    detail: { code: 'VOICE_PROVIDER_NOT_CONFIGURED', message: 'Nenhum provedor de clonagem está configurado.' },
  });
});

app.delete('/api/voice/profiles/:profileId', (req, res) => {
  const profiles = loadVoiceProfiles();
  const idx = profiles.findIndex((p) => p.id === req.params.profileId);
  if (idx === -1) return res.status(404).json({ detail: 'Perfil não encontrado.' });
  profiles.splice(idx, 1);
  saveVoiceProfiles(profiles);
  res.status(204).end();
});

// ---------------------------------------------------------------------------
// Media / 3D Tour Generation
// ---------------------------------------------------------------------------
function deterministicTour(topic, language = 'pt') {
  const idiom = language === 'pt' ? 'Português' : language;
  return {
    title: `${topic} — Roteiro 3D Educativo (${idiom})`,
    organ_id: null,
    scenes: [
      {
        scene_id: 1,
        camera_angle: 'Vista interna 3D da anatomia humana',
        visual_prompt: `Representação 3D didática de ${topic}`,
        narration: `Olá! Vamos explorar ${topic} passo a passo no Laboratório 3D do CRIZA.`,
        camera_move: 'zoom suave para a estrutura correspondente',
      },
      {
        scene_id: 2,
        camera_angle: 'Rotação 360° detalhada',
        visual_prompt: `${topic} com destaque funcional em 3D`,
        narration: `Repare nas relações anatómicas e funcionais essenciais de ${topic}.`,
        camera_move: 'rotação suave 360°',
      },
      {
        scene_id: 3,
        camera_angle: 'Visão topográfica translúcida',
        visual_prompt: `${topic} integrado nos sistemas adjacentes`,
        narration: `Observe como ${topic} se articula com os tecidos e sistemas vizinhos.`,
        camera_move: 'pan suave para contexto anatómico',
      },
      {
        scene_id: 4,
        camera_angle: 'Resumo final em 3D',
        visual_prompt: `Síntese visual 3D de ${topic}`,
        narration: `Em resumo, compreender ${topic} consolida a base anatómica e clínica.`,
        camera_move: 'zoom de saída final',
      },
    ],
  };
}

app.post('/api/media/generate-video', async (req, res) => {
  const topic = String(req.body?.topic || 'Anatomia Humana').trim();
  const language = String(req.body?.language || 'pt');
  const context = req.body?.context ? `\nContexto: ${req.body.context}` : '';
  let script = deterministicTour(topic, language);

  let raw = null;
  try {
    raw = await modelGateway.generate(
      `Produz um roteiro 3D educativo em JSON sobre "${topic}"${context} com {"title": "...", "organ_id": null, "scenes": [{"scene_id": 1, "camera_angle": "...", "visual_prompt": "...", "narration": "...", "camera_move": "..."}]} (4 a 5 cenas em ${language}).`,
      { agentName: 'Investigação Científica', jsonMode: true, temperature: 0.4 }
    );
  } catch {
    raw = null;
  }
  if (raw) {
    try {
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length) {
          script = {
            title: String(parsed.title || script.title),
            organ_id: parsed.organ_id || null,
            scenes: parsed.scenes.slice(0, 6).map((s, idx) => ({
              scene_id: idx + 1,
              camera_angle: String(s.camera_angle || `Enquadramento 3D ${idx + 1}`),
              visual_prompt: String(s.visual_prompt || topic),
              narration: String(s.narration || `Cena ${idx + 1} sobre ${topic}.`),
              camera_move: String(s.camera_move || 'zoom suave'),
            })),
          };
        }
      }
    } catch {
      // keep deterministic tour
    }
  }

  const jobId = `tour-${crypto.randomUUID().slice(0, 12)}`;
  const payload = {
    job_id: jobId,
    mode: 'interactive_3d_tour',
    status: 'done',
    title: script.title,
    script,
    provider: 'criza-interactive-tour',
  };
  videoJobs.set(jobId, payload);
  res.json(payload);
});

app.get('/api/media/video-status/:jobId', (req, res) => {
  const job = videoJobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ detail: 'Job não encontrado.' });
  res.json(job);
});

// ---------------------------------------------------------------------------
// Auth & Progress (In-memory fallback)
// ---------------------------------------------------------------------------
app.post('/api/auth/register', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || email.split('@')[0] || 'Estudante').trim();
  const password = String(req.body?.password || '');
  if (!email) return res.status(400).json({ detail: 'Email inválido.' });
  if (password.length < 6) return res.status(400).json({ detail: 'A palavra-passe deve ter pelo menos 6 caracteres.' });

  const user = { user_id: crypto.randomUUID(), email, name, password };
  const token = `criza-${crypto.randomUUID()}`;
  usersByEmail.set(email, user);
  usersByToken.set(token, user);
  res.status(201).json({ access_token: token, token_type: 'bearer', user_id: user.user_id, email, name });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const user = usersByEmail.get(email) || { user_id: crypto.randomUUID(), email, name: email.split('@')[0] };
  const token = `criza-${crypto.randomUUID()}`;
  usersByToken.set(token, user);
  res.json({ access_token: token, token_type: 'bearer', user_id: user.user_id, email: user.email, name: user.name });
});

app.post('/api/auth/logout', (_req, res) => res.status(204).end());

app.get('/api/auth/me', (req, res) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const user = usersByToken.get(token);
  if (!user) return res.status(401).json({ detail: 'Token inválido ou expirado.' });
  res.json({ user_id: user.user_id, email: user.email, name: user.name });
});

app.get('/api/auth/profiles', (req, res) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const user = usersByToken.get(token);
  if (!user) return res.status(401).json({ detail: 'Token inválido ou expirado.' });
  res.json([{ user_id: user.user_id, email: user.email, name: user.name }]);
});

app.get('/api/onboarding/:userId', (req, res) => {
  const userId = String(req.params.userId || '').trim();
  if (!userId) return res.status(400).json({ detail: 'Identificador de utilizador inválido.' });
  const profiles = loadStudentProfiles();
  const record = profiles[userId] || null;
  res.json({
    user_id: userId,
    onboarding: record?.onboarding || null,
    avatar_url: record?.avatarUrl ?? '',
    updated_at: record?.updatedAt || null,
  });
});

app.put('/api/onboarding/:userId', (req, res) => {
  const userId = String(req.params.userId || '').trim();
  const onboarding = req.body?.onboarding;
  if (!userId || !onboarding || typeof onboarding !== 'object') {
    return res.status(400).json({ detail: 'Dados de onboarding inválidos.' });
  }
  const profiles = loadStudentProfiles();
  const existing = profiles[userId] || {};
  const updatedAt = new Date().toISOString();
  profiles[userId] = {
    ...existing,
    userId,
    email: req.body?.email ? String(req.body.email).trim().toLowerCase() : (existing.email || null),
    name: req.body?.name ? String(req.body.name).trim() : (existing.name || null),
    avatarUrl: typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl : (existing.avatarUrl || ''),
    onboarding,
    updatedAt,
  };
  saveStudentProfiles(profiles);
  res.json({ ok: true, user_id: userId, onboarding, avatar_url: profiles[userId].avatarUrl, updated_at: updatedAt });
});

app.get('/api/profile/by-email', (req, res) => {
  const email = String(req.query?.email || '').trim().toLowerCase();
  if (!email) return res.status(400).json({ detail: 'E-mail inválido.' });
  const profiles = loadStudentProfiles();
  const match = Object.values(profiles).find((entry) => String(entry?.email || '').trim().toLowerCase() === email) || null;
  if (!match) return res.json({ profile: null });
  res.json({
    profile: {
      user_id: match.userId,
      email: match.email || email,
      name: match.name || null,
      avatar_url: match.avatarUrl || '',
      onboarding: match.onboarding || null,
      updated_at: match.updatedAt || null,
    },
  });
});

app.get('/api/profile/:userId', (req, res) => {
  const userId = String(req.params.userId || '').trim();
  if (!userId) return res.status(400).json({ detail: 'Identificador de utilizador inválido.' });
  const profiles = loadStudentProfiles();
  const record = profiles[userId] || null;
  if (!record) return res.json({ profile: null });
  res.json({
    profile: {
      user_id: record.userId || userId,
      email: record.email || null,
      name: record.name || null,
      avatar_url: record.avatarUrl || '',
      onboarding: record.onboarding || null,
      updated_at: record.updatedAt || null,
    },
  });
});

app.put('/api/profile/:userId', (req, res) => {
  const userId = String(req.params.userId || '').trim();
  if (!userId) return res.status(400).json({ detail: 'Identificador de utilizador inválido.' });
  const profiles = loadStudentProfiles();
  const existing = profiles[userId] || {};
  const updatedAt = new Date().toISOString();
  const nextAvatar = typeof req.body?.avatarUrl === 'string'
    ? req.body.avatarUrl
    : typeof req.body?.avatar_url === 'string'
      ? req.body.avatar_url
      : (existing.avatarUrl || '');
  const nextEmail = req.body?.email ? String(req.body.email).trim().toLowerCase() : (existing.email || null);
  const nextName = req.body?.name ? String(req.body.name).trim() : (existing.name || null);
  const nextOnboarding = req.body?.onboarding && typeof req.body.onboarding === 'object'
    ? req.body.onboarding
    : (existing.onboarding || null);

  profiles[userId] = {
    ...existing,
    userId,
    email: nextEmail,
    name: nextName,
    avatarUrl: nextAvatar,
    onboarding: nextOnboarding,
    updatedAt,
  };
  saveStudentProfiles(profiles);
  res.json({
    ok: true,
    profile: {
      user_id: userId,
      email: nextEmail,
      name: nextName,
      avatar_url: nextAvatar,
      onboarding: nextOnboarding,
      updated_at: updatedAt,
    },
  });
});

app.get('/api/conversations', (_req, res) => res.json([]));
app.get('/api/conversations/:id/messages', (_req, res) => res.json([]));
app.post('/api/conversations/message', (_req, res) => res.status(201).json({ ok: true }));
app.get('/api/progress', (_req, res) => res.json([]));

// ---------------------------------------------------------------------------
// Clinical Cases Simulation Engine (/api/clinical/*)
// ---------------------------------------------------------------------------
function resolveClinicalUserId(req) {
  return String(
    req.headers['x-criza-user-id'] ||
    req.query?.user_id ||
    req.body?.user_id ||
    'default-student'
  ).trim() || 'default-student';
}

app.get('/api/clinical/cases', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    const data = clinicalService.listCases(userId, req.query || {});
    res.json(data);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao listar casos clínicos.' });
  }
});

app.get('/api/clinical/cases/:caseId', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    res.json(clinicalService.getCaseOverview(userId, req.params.caseId));
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao obter caso clínico.' });
  }
});

app.post('/api/clinical/sessions', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    const data = clinicalService.startOrResumeSession(userId, {
      caseId: req.body?.case_id || req.body?.caseId,
      mode: req.body?.mode || 'simulation',
      challengeMinutes: req.body?.challenge_minutes ?? req.body?.challengeMinutes,
      forceNew: Boolean(req.body?.force_new ?? req.body?.forceNew),
    });
    res.status(201).json(data);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao iniciar simulação clínica.' });
  }
});

app.get('/api/clinical/sessions', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    res.json(clinicalService.listUserSessions(userId));
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao listar simulações.' });
  }
});

app.get('/api/clinical/sessions/:sessionId', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    res.json(clinicalService.getSessionState(userId, req.params.sessionId));
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao recuperar sessão clínica.' });
  }
});

app.post('/api/clinical/sessions/:sessionId/investigate', async (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    const data = await clinicalService.investigate(userId, req.params.sessionId, req.body || {});
    res.json(data);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro na investigação clínica.' });
  }
});

app.post('/api/clinical/sessions/:sessionId/exams', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    const examId = req.body?.exam_id || req.body?.examId;
    const data = clinicalService.orderExam(userId, req.params.sessionId, examId);
    res.json(data);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao solicitar exame complementar.' });
  }
});

app.post('/api/clinical/sessions/:sessionId/stage', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    const data = clinicalService.updateStage(userId, req.params.sessionId, req.body || {});
    res.json(data);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao atualizar etapa da simulação.' });
  }
});

app.post('/api/clinical/sessions/:sessionId/tutor', async (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    const data = await clinicalService.askTutor(userId, req.params.sessionId, {
      message: req.body?.message,
      targetAgent: req.body?.target_agent || req.body?.targetAgent,
    });
    res.json(data);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro no tutor clínico.' });
  }
});

app.post('/api/clinical/sessions/:sessionId/finalize', async (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    const data = await clinicalService.finalizeSession(userId, req.params.sessionId, req.body || {});
    res.json(data);
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao finalizar e avaliar simulação.' });
  }
});

app.get('/api/clinical/performance', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    res.json(clinicalService.getPerformanceOverview(userId));
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao obter métricas de desempenho.' });
  }
});

app.post('/api/clinical/bookmarks/:caseId', (req, res) => {
  try {
    const userId = resolveClinicalUserId(req);
    res.json(clinicalService.toggleBookmark(userId, req.params.caseId));
  } catch (err) {
    res.status(err?.status || 500).json({ detail: err?.message || 'Erro ao guardar caso.' });
  }
});

// ---------------------------------------------------------------------------
// Frontend Hosting (Vite dev middleware or built static dist in production)
// ---------------------------------------------------------------------------
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const urlPath = request.url || '';
  if (urlPath.startsWith('/ws/agents/') || urlPath.startsWith('/ws/chat/')) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

wss.on('connection', (ws, request) => {
  const urlPath = (request.url || '').split('?')[0];

  if (urlPath.startsWith('/ws/agents/')) {
    const sessionId = decodeURIComponent(urlPath.slice('/ws/agents/'.length)) || 'default';
    ws.on('message', async (raw) => {
      let payload;
      try {
        payload = JSON.parse(raw.toString('utf-8'));
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: 'JSON inválido.' }));
        return;
      }
      const query = String(payload?.query || '').trim();
      if (!query) {
        ws.send(JSON.stringify({ type: 'error', message: 'A consulta não pode estar vazia.' }));
        return;
      }
      try {
        const result = await runMultiAgent({
          query,
          sessionId,
          targetAgent: payload?.target_agent || null,
          context: payload?.context || {},
          onProgress: (evt) => {
            if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(evt));
          },
        });
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({ type: 'result', data: result }));
        }
      } catch (err) {
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({ type: 'error', message: err?.message || 'Erro no sistema multiagente.' }));
        }
      }
    });
    return;
  }

  if (urlPath.startsWith('/ws/chat/')) {
    const conversationId = decodeURIComponent(urlPath.slice('/ws/chat/'.length)) || 'default';
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: 'voice_state', conversation_id: conversationId, state: 'LISTENING' }));
    }
    ws.on('message', async (raw) => {
      const message = raw.toString('utf-8');
      if (ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: 'voice_state', conversation_id: conversationId, state: 'THINKING' }));
      }
      try {
        const result = await runSimpleChat({ conversationId, message });
        if (ws.readyState !== ws.OPEN) return;
        ws.send(JSON.stringify({
          type: 'agent',
          conversation_id: conversationId,
          agent_id: result.metadata.agent_id,
          agent_name: result.metadata.agent_name,
        }));
        ws.send(JSON.stringify({ type: 'token', conversation_id: conversationId, text: result.response }));
        ws.send(JSON.stringify({ type: 'voice_state', conversation_id: conversationId, state: 'SPEAKING' }));
        ws.send(JSON.stringify({
          type: 'complete',
          conversation_id: conversationId,
          reply: result.response,
          agent_id: result.metadata.agent_id,
          agent_name: result.metadata.agent_name,
          sources: result.metadata.sources,
          disclaimer: result.metadata.disclaimer,
        }));
        ws.send(JSON.stringify({ type: 'voice_state', conversation_id: conversationId, state: 'IDLE' }));
      } catch (err) {
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({ type: 'error', text: err?.message || 'Erro no WebSocket' }));
        }
      }
    });
  }
});

async function start() {
  const distDir = path.resolve(__dirname, 'frontend/dist');

  if (!IS_PROD) {
    app.get('/api/anatomy/manifest', (_req, res) => {
      const publicModelsDir = path.resolve(__dirname, 'frontend/public/models');
      const completePath = path.join(publicModelsDir, 'z-anatomy-complete.glb');
      res.json({
        completeModel: fs.existsSync(completePath),
        completeUrl: '/models/z-anatomy-complete.glb',
      });
    });

    app.use(['/models', '/draco'], (req, res, next) => {
      const publicRoot = path.resolve(__dirname, 'frontend/public');
      const requested = path.resolve(publicRoot, `.${req.baseUrl}${req.path}`);
      if (!requested.startsWith(publicRoot + path.sep) || !fs.existsSync(requested) || fs.statSync(requested).isDirectory()) {
        return res.status(404).json({ detail: 'Asset not found.' });
      }
      return next();
    });

    const viteEntry = require.resolve('vite', { paths: [__dirname, path.join(__dirname, 'frontend')] });
    const { createServer: createViteServer } = await import(pathToFileURL(viteEntry).href);
    const vite = await createViteServer({
      root: path.resolve(__dirname, 'frontend'),
      configFile: path.resolve(__dirname, 'frontend/vite.config.js'),
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.get('/api/anatomy/manifest', (_req, res) => {
      const completePath = path.join(distDir, 'models', 'z-anatomy-complete.glb');
      res.json({
        completeModel: fs.existsSync(completePath),
        completeUrl: '/models/z-anatomy-complete.glb',
      });
    });

    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      const staticAssetExt = /\.(?:glb|gltf|bin|wasm|json|png|jpe?g|webp|svg|ico|map|css|js|woff2?|ttf)$/i;
      if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/models/') ||
        req.path.startsWith('/draco/') ||
        staticAssetExt.test(req.path)
      ) {
        return res.status(404).json({ detail: 'Asset not found.' });
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`[CRIZA] Server listening on http://${HOST}:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

start().catch((err) => {
  console.error('[CRIZA] Failed to start server:', err);
  process.exit(1);
});
