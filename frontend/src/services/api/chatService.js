import { apiRequest } from './apiClient.js';
import { API_BASE_URL } from '../../config/env.js';
import { conversationStore } from '../../stores/conversation/conversationStore.js';
import { getCurrentStoredUser } from './authService.js';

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

export async function sendImageMessage({ file, message, conversationId = 'criza-assistant', communicationStyle = 'didactic', signal = null }) {
  const form = new FormData();
  form.append('image', file);
  form.append('message', message);
  form.append('conversation_id', conversationId);
  form.append('communication_style', communicationStyle);

  const response = await fetch(`${API_BASE_URL}/api/chat/vision`, {
    method: 'POST',
    body: form,
    signal,
  });
  if (!response.ok) {
    let detail = 'Não foi possível analisar a imagem.';
    try {
      const body = await response.json();
      if (body.detail) detail = body.detail;
    } catch (_) {}
    throw new Error(detail);
  }
  return response.json();
}
