import { API_BASE_URL } from '../../config/env.js';
import { authStore } from '../../stores/auth/authStore.js';

function authorizationHeaders() {
  const token = authStore.getState().accessToken;
  if (!token) throw new Error('Inicie sessão para utilizar os serviços de voz.');
  return { Authorization: `Bearer ${token}` };
}

async function readError(response, fallback) {
  const payload = await response.json().catch(() => ({}));
  return payload?.detail || fallback;
}

export async function getVoiceProfiles() {
  const response = await fetch(`${API_BASE_URL}/api/voice/profiles`, {
    headers: authorizationHeaders(),
  });
  if (!response.ok) throw new Error(await readError(response, 'Não foi possível listar os perfis de voz.'));
  return response.json();
}

export async function getVoiceStatus() {
  const response = await fetch(`${API_BASE_URL}/api/voice/status`);
  if (!response.ok) throw new Error(await readError(response, 'Não foi possível consultar o estado da voz.'));
  return response.json();
}

// Voice cloning is intentionally disabled in C2.
export async function cloneVoiceProfile() {
  throw new Error('A clonagem de voz está desactivada nesta versão.');
}

export async function deleteVoiceProfile() {
  throw new Error('Não existem perfis de voz pessoais activos.');
}

export async function transcribeAudio(file, language = 'Português') {
  if (!(file instanceof Blob) || file.size === 0) throw new Error('Grave ou seleccione um áudio válido.');
  const form = new FormData();
  form.append('audio', file, file.name || 'criza-audio.webm');
  form.append('language', language);
  const response = await fetch(`${API_BASE_URL}/api/voice/transcribe`, {
    method: 'POST',
    headers: authorizationHeaders(),
    body: form,
  });
  if (!response.ok) throw new Error(await readError(response, 'Falha ao transcrever o áudio.'));
  return response.json();
}

export async function synthesizeVoice(text) {
  const response = await fetch(`${API_BASE_URL}/api/voice/synthesize`, {
    method: 'POST',
    headers: { ...authorizationHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language: 'pt-PT', voice: 'Kore' }),
  });

  if (response.status === 503) {
    const detail = await readError(response, 'O serviço de síntese não está configurado.');
    const error = new Error('VOICE_PROVIDER_NOT_CONFIGURED');
    error.code = 'VOICE_PROVIDER_NOT_CONFIGURED';
    error.detail = detail;
    throw error;
  }
  if (!response.ok) throw new Error(await readError(response, 'Falha ao preparar a síntese de voz.'));
  return response.arrayBuffer();
}
