import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PDFParse } from 'pdf-parse';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const RAG_STORE_FILE = path.join(DATA_DIR, 'rag_store.json');
const KNOWLEDGE_STORE_FILE = path.join(DATA_DIR, 'knowledge_documents.json');

const EMBEDDING_DIM = 768;
const MIN_SCORE = 0.05;

export const ACTIVE_AGENT_NAMES = [
  'tutor',
  'research',
  'anatomy',
  'clinical_skills',
  'pharmacology',
  'obstetrics',
  'pathology',
  'clinical_reasoning',
  'visualization_3d',
  'vision',
  'voice',
  'automation_memory',
  'global',
];

function deterministicEmbedding(text) {
  const vector = new Float64Array(EMBEDDING_DIM);
  const tokens = (String(text || '').toLowerCase().match(/[0-9a-zà-ÿ_]+/g)) || [];
  for (const token of tokens) {
    const digest = crypto.createHash('sha256').update(token, 'utf-8').digest();
    for (let offset = 0; offset < 16; offset += 4) {
      const pos = digest.readUInt32BE(offset) % EMBEDDING_DIM;
      const sign = digest[offset] % 2 === 0 ? 1.0 : -1.0;
      vector[pos] += sign;
    }
  }
  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) normSq += vector[i] * vector[i];
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < EMBEDDING_DIM; i++) vector[i] = Number((vector[i] / norm).toFixed(6));
  }
  return Array.from(vector);
}

function cosineSimilarity(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || !left.length || !right.length) return 0;
  const len = Math.min(left.length, right.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const a = Number(left[i]) || 0;
    const b = Number(right[i]) || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function chunkText(text, chunkSize = 800, overlap = 100) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const chunks = [];
  let start = 0;
  while (start < normalized.length) {
    const end = Math.min(start + chunkSize, normalized.length);
    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

export async function extractPdfText(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const data = await parser.getText();
    return String(data?.text || '').trim();
  } finally {
    await parser.destroy();
  }
}

class RAGService {
  constructor() {
    this._ensureStores();
  }

  _ensureStores() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(RAG_STORE_FILE)) {
      this._writeRagStore({ chunks: [], feedback: [], next_chunk_id: 1, next_feedback_id: 1 });
    }
    if (!fs.existsSync(KNOWLEDGE_STORE_FILE)) {
      this._writeKnowledgeStore([]);
    }
  }

  _readRagStore() {
    try {
      const data = JSON.parse(fs.readFileSync(RAG_STORE_FILE, 'utf-8'));
      if (data && typeof data === 'object') {
        data.chunks ||= [];
        data.feedback ||= [];
        data.next_chunk_id ||= 1;
        data.next_feedback_id ||= 1;
        return data;
      }
    } catch {
      // ignore
    }
    return { chunks: [], feedback: [], next_chunk_id: 1, next_feedback_id: 1 };
  }

  _writeRagStore(data) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${RAG_STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf-8');
    fs.renameSync(tmp, RAG_STORE_FILE);
  }

  _readKnowledgeStore() {
    try {
      const data = JSON.parse(fs.readFileSync(KNOWLEDGE_STORE_FILE, 'utf-8'));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  _writeKnowledgeStore(docs) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${KNOWLEDGE_STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(docs, null, 2), 'utf-8');
    fs.renameSync(tmp, KNOWLEDGE_STORE_FILE);
  }

  ingestText(agentName, sourceTitle, text) {
    const agent = String(agentName || 'global').trim().toLowerCase() || 'global';
    const title = String(sourceTitle || 'Sem título').trim() || 'Sem título';
    const chunks = chunkText(text);
    if (!chunks.length) return 0;

    const store = this._readRagStore();
    let nextId = Number(store.next_chunk_id || 1);
    const createdAt = new Date().toISOString();

    for (const chunk of chunks) {
      store.chunks.push({
        id: nextId++,
        agent_name: agent,
        source_title: title,
        content: chunk,
        embedding: deterministicEmbedding(chunk),
        created_at: createdAt,
      });
    }
    store.next_chunk_id = nextId;
    this._writeRagStore(store);
    return chunks.length;
  }

  searchKnowledge(agentName, query, topK = 3) {
    const agent = String(agentName || 'global').trim().toLowerCase() || 'global';
    const limit = Math.max(1, Number(topK) || 3);
    const queryEmb = deterministicEmbedding(query || '');
    const store = this._readRagStore();

    const results = [];
    for (const chunk of store.chunks) {
      if (chunk.agent_name !== agent && chunk.agent_name !== 'global') continue;
      const score = cosineSimilarity(queryEmb, chunk.embedding);
      if (score < MIN_SCORE) continue;
      results.push({
        agent_name: chunk.agent_name,
        source_title: chunk.source_title,
        content: chunk.content,
        score: Number(score.toFixed(6)),
      });
    }
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }

  saveFeedback({ sessionId = 'default', agentName = 'global', userQuery, agentResponse, rating, correctedResponse = null }) {
    const agent = String(agentName || 'global').trim().toLowerCase() || 'global';
    const store = this._readRagStore();
    const feedbackId = Number(store.next_feedback_id || 1);
    store.feedback.push({
      id: feedbackId,
      session_id: sessionId || 'default',
      agent_name: agent,
      user_query: userQuery || '',
      agent_response: agentResponse || '',
      corrected_response: correctedResponse || null,
      rating: Number(rating),
      query_embedding: deterministicEmbedding(userQuery || ''),
      created_at: new Date().toISOString(),
    });
    store.next_feedback_id = feedbackId + 1;
    this._writeRagStore(store);
    return feedbackId;
  }

  searchValidatedExamples(agentName, query, topK = 2) {
    const agent = String(agentName || 'global').trim().toLowerCase() || 'global';
    const limit = Math.max(1, Number(topK) || 2);
    const queryEmb = deterministicEmbedding(query || '');
    const store = this._readRagStore();

    const results = [];
    for (const item of store.feedback) {
      if (item.agent_name !== agent) continue;
      if (!(Number(item.rating) > 0 || item.corrected_response)) continue;
      const score = cosineSimilarity(queryEmb, item.query_embedding);
      if (score < MIN_SCORE) continue;
      results.push({
        session_id: item.session_id,
        agent_name: item.agent_name,
        user_query: item.user_query,
        agent_response: item.agent_response,
        corrected_response: item.corrected_response,
        rating: Number(item.rating),
        score: Number(score.toFixed(6)),
      });
    }
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }

  listDocuments(agentName = null) {
    const filter = agentName ? String(agentName).trim().toLowerCase() : null;
    const store = this._readRagStore();
    const grouped = new Map();

    for (const chunk of store.chunks) {
      const agent = String(chunk.agent_name || 'global');
      if (filter && agent !== filter) continue;
      const title = String(chunk.source_title || 'Sem título');
      const key = `${title}:::${agent}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          source_title: title,
          agent_name: agent,
          chunk_count: 0,
          created_at: chunk.created_at || '',
          preview: '',
          chunks: [],
        };
        grouped.set(key, entry);
      }
      entry.chunk_count += 1;
      if (entry.chunks.length < 24) entry.chunks.push(chunk.content || '');
      if (!entry.preview) entry.preview = String(chunk.content || '').slice(0, 240);
      if (chunk.created_at && (!entry.created_at || chunk.created_at > entry.created_at)) {
        entry.created_at = chunk.created_at;
      }
    }

    return Array.from(grouped.values()).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }

  deleteDocument(sourceTitle, agentName = null) {
    const title = String(sourceTitle || '').trim();
    if (!title) return 0;
    const filter = agentName ? String(agentName).trim().toLowerCase() : null;
    const store = this._readRagStore();
    const before = store.chunks.length;
    store.chunks = store.chunks.filter((chunk) => {
      const matchTitle = String(chunk.source_title || '') === title;
      const matchAgent = !filter || String(chunk.agent_name || 'global') === filter;
      return !(matchTitle && matchAgent);
    });
    const removed = before - store.chunks.length;
    if (removed > 0) this._writeRagStore(store);
    return removed;
  }

  getTrainingStats() {
    const store = this._readRagStore();
    const agents = {};
    for (const name of ACTIVE_AGENT_NAMES) {
      agents[name] = { documents: 0, chunks: 0, total_feedback: 0, validated_feedback: 0 };
    }
    const docsByAgent = new Map();

    for (const chunk of store.chunks) {
      const name = String(chunk.agent_name || 'global');
      if (!agents[name]) agents[name] = { documents: 0, chunks: 0, total_feedback: 0, validated_feedback: 0 };
      agents[name].chunks += 1;
      if (!docsByAgent.has(name)) docsByAgent.set(name, new Set());
      docsByAgent.get(name).add(String(chunk.source_title || ''));
    }

    for (const item of store.feedback) {
      const name = String(item.agent_name || 'global');
      if (!agents[name]) agents[name] = { documents: 0, chunks: 0, total_feedback: 0, validated_feedback: 0 };
      agents[name].total_feedback += 1;
      if (Number(item.rating) > 0 || item.corrected_response) {
        agents[name].validated_feedback += 1;
      }
    }

    for (const [name, set] of docsByAgent.entries()) {
      agents[name].documents = set.size;
    }

    let totalDocuments = 0;
    let totalChunks = 0;
    let totalFeedback = 0;
    let validatedFeedback = 0;
    for (const entry of Object.values(agents)) {
      totalDocuments += entry.documents;
      totalChunks += entry.chunks;
      totalFeedback += entry.total_feedback;
      validatedFeedback += entry.validated_feedback;
    }

    return {
      storage_backend: 'json',
      total_documents: totalDocuments,
      total_chunks: totalChunks,
      total_feedback: totalFeedback,
      validated_feedback: validatedFeedback,
      by_agent: agents,
    };
  }

  // Knowledge library (/api/knowledge/*)
  async indexKnowledgeDocument({ filename, buffer, title = null, category = 'Clínica', mimeType = null }) {
    const ext = path.extname(filename || '').toLowerCase();
    let text = '';
    if (ext === '.pdf') {
      text = await extractPdfText(buffer);
    } else if (ext === '.txt' || ext === '.md') {
      text = buffer.toString('utf-8');
    } else {
      throw new Error('Formato não suportado. Utilize PDF, TXT ou MD.');
    }

    const docId = crypto.randomUUID();
    const chunks = chunkText(text, 800, 150).map((chunk, idx) => ({
      chunk_index: idx,
      page: null,
      text: chunk,
      embedding: deterministicEmbedding(chunk),
    }));

    const doc = {
      id: docId,
      title: title || path.basename(filename || 'documento', ext),
      category,
      filename,
      mime_type: mimeType,
      created_at: new Date().toISOString(),
      chunk_count: chunks.length,
      chunks,
    };

    const docs = this._readKnowledgeStore();
    docs.push(doc);
    this._writeKnowledgeStore(docs);
    return { id: docId, title: doc.title, category, chunk_count: chunks.length, filename };
  }

  listKnowledgeDocuments() {
    return this._readKnowledgeStore().map(({ chunks, ...rest }) => rest);
  }

  deleteKnowledgeDocument(docId) {
    const docs = this._readKnowledgeStore();
    const next = docs.filter((d) => d.id !== docId);
    if (next.length === docs.length) return false;
    this._writeKnowledgeStore(next);
    return true;
  }

  searchKnowledgeLibrary(query, topK = 4) {
    const queryEmb = deterministicEmbedding(query || '');
    const results = [];
    for (const doc of this._readKnowledgeStore()) {
      for (const chunk of doc.chunks || []) {
        const score = cosineSimilarity(queryEmb, chunk.embedding);
        results.push({
          doc_id: doc.id,
          title: doc.title,
          category: doc.category,
          page: chunk.page,
          text: chunk.text,
          score: Number(score.toFixed(6)),
          citation: chunk.page ? `${doc.title} — Pág. ${chunk.page}` : doc.title,
        });
      }
    }
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, Math.max(1, Math.min(Number(topK) || 4, 20)));
  }
}

export const ragService = new RAGService();
