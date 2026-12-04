import { apiRequest, API_URL } from './apiClient.js';

export async function generateInteractiveTour({ topic, context = null, language = 'pt', organId = null, focusOrgan = false } = {}) {
  return apiRequest('/api/media/tours', {
    method: 'POST',
    timeoutMs: 120000,
    body: JSON.stringify({
      topic: topic,
      context,
      language,
      organ_id: organId || null,
      focus_organ: focusOrgan,
    }),
  });
}

// Backward-compatible aliases for existing Laboratory UI imports.
export const generateVideo = generateInteractiveTour;

export async function getInteractiveTour(jobId) {
  return apiRequest(`/api/media/tours/${encodeURIComponent(jobId)}`, { method: 'GET' });
}

export const getVideoStatus = getInteractiveTour;


import { authStore } from '../../stores/auth/authStore.js';

function mediaHeaders() {
  const token = authStore.getState().accessToken;
  if (!token) throw new Error('Inicie sessão para gerir ficheiros multimodais.');
  return { Authorization: `Bearer ${token}` };
}

async function mediaResponse(response, fallback) {
  if (!response.ok) {
    let detail = fallback;
    try { detail = (await response.json()).detail || fallback; } catch (_) {}
    throw new Error(detail);
  }
  return response.json();
}

export async function uploadMediaAsset(file) {
  const form = new FormData();
  form.append('file', file, file.name || 'upload');
  const response = await fetch(`${API_URL}/api/media/assets`, {
    method: 'POST',
    headers: mediaHeaders(),
    body: form,
  });
  return mediaResponse(response, 'Não foi possível carregar o ficheiro.');
}

export async function listMediaAssets({ limit = 20, offset = 0 } = {}) {
  const response = await fetch(`${API_URL}/api/media/assets?limit=${limit}&offset=${offset}`, {
    headers: mediaHeaders(),
  });
  return mediaResponse(response, 'Não foi possível listar os ficheiros.');
}

export async function getMediaAsset(assetId) {
  const response = await fetch(`${API_URL}/api/media/assets/${encodeURIComponent(assetId)}`, {
    headers: mediaHeaders(),
  });
  return mediaResponse(response, 'Não foi possível consultar o ficheiro.');
}

export async function analyzeMediaAsset(assetId, prompt) {
  const response = await fetch(`${API_URL}/api/media/assets/${encodeURIComponent(assetId)}/analyze`, {
    method: 'POST',
    headers: { ...mediaHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });
  return mediaResponse(response, 'Não foi possível iniciar a análise.');
}

export async function deleteMediaAsset(assetId) {
  const response = await fetch(`${API_URL}/api/media/assets/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
    headers: mediaHeaders(),
  });
  return mediaResponse(response, 'Não foi possível eliminar o ficheiro.');
}

export async function downloadMediaAsset(assetId) {
  const response = await fetch(`${API_URL}/api/media/assets/${encodeURIComponent(assetId)}/content`, {
    headers: mediaHeaders(),
  });
  if (!response.ok) throw new Error('Não foi possível descarregar o ficheiro privado.');
  return response.blob();
}
