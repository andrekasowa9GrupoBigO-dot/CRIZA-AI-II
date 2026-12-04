import { apiRequest } from './apiClient.js';
import { API_BASE_URL } from '../../config/env.js';
import { conversationStore } from '../../stores/conversation/conversationStore.js';
import { getCurrentStoredUser } from './authService.js';
import { authStore } from '../../stores/auth/authStore.js';

export function sendChatMessage(message, conversationId = 'default', historyOverride = null, timeoutMs = undefined, extraOptions = null) {
  const history = Array.isArray(historyOverride)
    ? historyOverride
    : conversationStore.getState().messages.slice(-10).map((item) => ({
      role: item.role,
      content: item.content,
    })).filter((item) => item.content);

  const studentProfile = getCurrentStoredUser()?.onboarding?.structuredProfile || null;

  return apiRequest('/api/chat/message', {
    method: 'POST',
    body: JSON.stringify({
      conversation_id: conversationId,
      message,
      history,
      ...(studentProfile ? { student_profile: studentProfile } : {}),
      ...(extraOptions?.systemInstruction ? { system_instruction: extraOptions.systemInstruction } : {}),
      ...(extraOptions?.anatomyContext ? { anatomy_context: extraOptions.anatomyContext } : {}),
      ...(extraOptions?.agentName ? { agent_name: extraOptions.agentName } : {}),
    }),
    timeoutMs,
  });
}

async function sendMediaFileMessage({ file, message, conversationId = 'criza-assistant', communicationStyle = 'didactic', signal = null, kind = 'image' }) {
  const token = authStore.getState().accessToken;
  if (!token) throw new Error('Inicie sessão para analisar ficheiros.');

  const form = new FormData();
  form.append('file', file, file.name || 'imagem.png');
  const upload = await fetch(`${API_BASE_URL}/api/media/assets`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    signal,
  });
  if (!upload.ok) {
    let detail = 'Não foi possível guardar a imagem de forma privada.';
    try { detail = (await upload.json()).detail || detail; } catch (_) {}
    throw new Error(detail);
  }
  const asset = await upload.json();
  const analysisRequest = await fetch(`${API_BASE_URL}/api/media/assets/${encodeURIComponent(asset.asset_id)}/analyze`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: `${kind === 'document' ? 'Analisa este documento para fins de estudo médico.' : 'Analisa esta imagem para fins de estudo médico.'} Estilo de comunicação: ${communicationStyle}. Pergunta do estudante: ${String(message || '').trim() || 'Apresenta uma síntese rigorosa e os conceitos relevantes.'}`,
    }),
    signal,
  });
  if (!analysisRequest.ok) {
    let detail = 'Não foi possível iniciar a análise multimodal.';
    try { detail = (await analysisRequest.json()).detail || detail; } catch (_) {}
    throw new Error(detail);
  }

  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw new DOMException('Pedido cancelado.', 'AbortError');
    const statusResponse = await fetch(`${API_BASE_URL}/api/media/assets/${encodeURIComponent(asset.asset_id)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    if (!statusResponse.ok) throw new Error('Não foi possível consultar o estado da análise.');
    const current = await statusResponse.json();
    if (current.status === 'completed' && current.analysis?.response) {
      const disclaimer = current.analysis.disclaimer || 'Análise exclusivamente educativa; não substitui diagnóstico clínico.';
      return {
        conversation_id: conversationId,
        response: current.analysis.response,
        metadata: {
          asset_id: asset.asset_id,
          sources: ['CRIZA AI — Análise multimodal'],
          limitations: disclaimer,
          disclaimer,
          routed_agent: 'Anatomia e Fisiologia',
          agent_id: 'anatomy-physiology',
          agent_name: 'Anatomia e Fisiologia',
          provider: 'ModelGateway',
        },
      };
    }
    if (current.status === 'failed') {
      throw new Error(current.failure_reason || 'A análise multimodal falhou.');
    }
    await new Promise((resolve, reject) => {
      const finish = () => { signal?.removeEventListener('abort', onAbort); resolve(); };
      const timer = setTimeout(finish, 900);
      const onAbort = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        reject(new DOMException('Pedido cancelado.', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }
  throw new Error('A análise demorou mais do que o esperado. Consulte o ficheiro na sua biblioteca multimodal.');
}


export function sendImageMessage(options = {}) {
  return sendMediaFileMessage({ ...options, kind: 'image' });
}

export function sendDocumentMessage(options = {}) {
  return sendMediaFileMessage({ ...options, kind: 'document' });
}
