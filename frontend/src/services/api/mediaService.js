import { apiRequest } from './apiClient.js';

export async function generateVideo({ topic, context = null, language = 'pt', organId = null, focusOrgan = false } = {}) {
  return apiRequest('/api/media/generate-video', {
    method: 'POST',
    body: JSON.stringify({
      topic: topic,
      context,
      language,
      organ_id: organId || null,
      focus_organ: focusOrgan,
    }),
  });
}

export async function getVideoStatus(jobId) {
  return apiRequest(`/api/media/video-status/${encodeURIComponent(jobId)}`, { method: 'GET' });
}
