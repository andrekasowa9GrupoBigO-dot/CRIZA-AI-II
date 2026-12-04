import { API_BASE_URL } from '../../config/env.js';
import { authStore } from '../../stores/auth/authStore.js';

function authHeaders(extra = {}) {
  const token = authStore.getState().accessToken;
  if (!token) throw new Error('Inicie sessão para aceder à biblioteca.');
  return { Authorization: `Bearer ${token}`, ...extra };
}

async function readResponse(response, fallback) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.detail || fallback);
  return payload;
}

export async function uploadKnowledge(file, title, category) {
  const form = new FormData();
  form.append('file', file);
  if (title) form.append('title', title);
  form.append('category', category || 'Clínica');

  const response = await fetch(`${API_BASE_URL}/api/knowledge/documents`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  });
  return readResponse(response, 'Falha ao indexar documento.');
}

export async function listKnowledgeDocuments() {
  const response = await fetch(`${API_BASE_URL}/api/knowledge/documents`, {
    headers: authHeaders(),
  });
  return readResponse(response, 'Não foi possível listar a biblioteca.');
}

export async function deleteKnowledgeDocument(docId) {
  const response = await fetch(`${API_BASE_URL}/api/knowledge/documents/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  return readResponse(response, 'Não foi possível remover o documento.');
}

export async function searchKnowledge(query, topK = 4) {
  const response = await fetch(`${API_BASE_URL}/api/knowledge/search`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ query, top_k: topK }),
  });
  return readResponse(response, 'Falha na pesquisa documental.');
}
