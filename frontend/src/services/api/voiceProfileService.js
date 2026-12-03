import { API_BASE_URL } from '../../config/env.js';

export async function getVoiceProfiles() {
  const response = await fetch(`${API_BASE_URL}/api/voice/profiles`);
  if (!response.ok) throw new Error('Não foi possível listar os perfis de voz.');
  return response.json();
}

export async function getVoiceStatus() {
  const response = await fetch(`${API_BASE_URL}/api/voice/status`);
  if (!response.ok) throw new Error('Não foi possível consultar o estado da voz.');
  return response.json();
}

export async function cloneVoiceProfile({ file = null, name, consentConfirmed, manualVoiceId = null }) {
  const form = new FormData();
  if (file) form.append('audio_file', file);
  form.append('name', name);
  form.append('consent_confirmed', String(consentConfirmed));
  if (manualVoiceId) form.append('manual_voice_id', manualVoiceId);

  const response = await fetch(`${API_BASE_URL}/api/voice/clone-profile`, {
    method: 'POST',
    body: form,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.detail || 'Não foi possível guardar a amostra vocal.');
  return payload;
}

export async function deleteVoiceProfile(profileId) {
  const response = await fetch(`${API_BASE_URL}/api/voice/profiles/${encodeURIComponent(profileId)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.detail || 'Não foi possível eliminar o perfil.');
  }
}

export async function synthesizeVoice(text, profileId = null) {
  const response = await fetch(`${API_BASE_URL}/api/voice/synthesize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, profile_id: profileId }),
  });

  if (response.status === 503) {
    let payload = null;
    try { payload = await response.json(); } catch (_) {}
    const error = new Error('VOICE_PROVIDER_NOT_CONFIGURED');
    error.code = 'VOICE_PROVIDER_NOT_CONFIGURED';
    error.detail = payload?.detail;
    throw error;
  }

  if (!response.ok) throw new Error('Falha ao preparar a síntese de voz.');
  return response.arrayBuffer();
}
