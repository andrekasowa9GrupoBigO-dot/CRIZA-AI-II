import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'sessions.json');

class ConversationMemoryService {
  constructor() {
    this._ensureStore();
  }

  _ensureStore() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(STORE_FILE)) {
      this._writeStore({ sessions: {}, next_id: 1 });
    }
  }

  _readStore() {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        data.sessions ||= {};
        data.next_id ||= 1;
        return data;
      }
    } catch {
      // ignore and return empty
    }
    return { sessions: {}, next_id: 1 };
  }

  _writeStore(data) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, STORE_FILE);
  }

  addMessage(sessionId, role, content, metadata = {}) {
    const cleanRole = String(role || '').trim().toLowerCase();
    if (cleanRole !== 'user' && cleanRole !== 'assistant') {
      throw new Error("role deve ser 'user' ou 'assistant'");
    }
    const cleanSession = String(sessionId || 'default').trim() || 'default';
    const cleanContent = String(content || '').trim();
    if (!cleanContent) return 0;

    const store = this._readStore();
    const messages = (store.sessions[cleanSession] ||= []);
    const messageId = Number(store.next_id || 1);
    messages.push({
      id: messageId,
      session_id: cleanSession,
      role: cleanRole,
      content: cleanContent,
      metadata: metadata && typeof metadata === 'object' ? metadata : {},
      created_at: new Date().toISOString(),
    });
    store.next_id = messageId + 1;
    this._writeStore(store);
    return messageId;
  }

  getHistory(sessionId, limit = 20) {
    const cleanSession = String(sessionId || 'default').trim() || 'default';
    const size = Math.max(1, Math.min(Number(limit) || 20, 100));
    const store = this._readStore();
    const messages = [...(store.sessions[cleanSession] || [])];
    messages.sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
    return messages.slice(-size).map((item) => ({
      id: Number(item.id || 0),
      session_id: cleanSession,
      role: item.role,
      content: item.content,
      metadata: item.metadata && typeof item.metadata === 'object' ? item.metadata : {},
      created_at: item.created_at || '',
    }));
  }

  getRecentContextSummary(sessionId, limit = 6) {
    const messages = this.getHistory(sessionId, limit);
    if (!messages.length) return '';
    const lines = messages.map((item) => {
      const role = item.role === 'user' ? 'Utilizador' : 'CRIZA';
      let content = String(item.content || '').replace(/\n+/g, ' ').trim();
      if (content.length > 400) content = `${content.slice(0, 397)}...`;
      return `${role}: ${content}`;
    });
    return `Histórico recente da conversa:\n${lines.join('\n')}`;
  }

  clearHistory(sessionId) {
    const cleanSession = String(sessionId || 'default').trim() || 'default';
    const store = this._readStore();
    const removed = (store.sessions[cleanSession] || []).length;
    delete store.sessions[cleanSession];
    this._writeStore(store);
    return removed;
  }
}

export const memoryService = new ConversationMemoryService();
