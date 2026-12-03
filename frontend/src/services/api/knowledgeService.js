import { API_BASE_URL } from '../../config/env.js';

export async function uploadKnowledge(file, title, category) {
  const form = new FormData();
  form.append('file', file);
  if (title) form.append('title', title);
  form.append('category', category);

  const response = await fetch(`${API_BASE_URL}/api/knowledge/upload`, { method: 'POST', body: form });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.detail || 'Falha ao indexar documento.');
  return payload;
}

export async function listKnowledgeDocuments() {
  const response = await fetch(`${API_BASE_URL}/api/knowledge/documents`);
  if (!response.ok) throw new Error('Não foi possível listar a biblioteca.');
  return response.json();
}

export async function deleteKnowledgeDocument(docId) {
  const response = await fetch(`${API_BASE_URL}/api/knowledge/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Não foi possível remover o documento.');
  return response.json();
}

export async function searchKnowledge(query, topK = 4) {
  const response = await fetch(`${API_BASE_URL}/api/knowledge/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, top_k: topK }),
  });
  if (!response.ok) throw new Error('Falha na pesquisa documental.');
  return response.json();
}
