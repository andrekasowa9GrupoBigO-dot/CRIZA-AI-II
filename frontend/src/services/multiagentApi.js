import { API_BASE_URL } from '../config/env.js';
import { getCurrentStoredUser } from './api/authService.js';
import { authStore } from '../stores/auth/authStore.js';

const DEFAULT_TIMEOUT_MS = 120000;

function networkErrorMessage() {
  return `Não foi possível contactar o servidor CRIZA em ${API_BASE_URL}. Confirme que o backend FastAPI está em execução (porta 8000) e que o Ollama está activo.`;
}

function withStudentProfile(context) {
  const profile = getCurrentStoredUser()?.onboarding?.structuredProfile || null;
  return profile ? { ...(context || {}), student_profile: profile } : { ...(context || {}) };
}

export async function askMultiAgent({
  query,
  sessionId = 'default',
  targetAgent = null,
  context = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
  signal = null,
} = {}) {
  const cleanQuery = String(query ?? '').trim();
  if (!cleanQuery) {
    throw new Error('Escreva uma pergunta antes de enviar ao sistema multiagente.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const abortFromSignal = () => controller.abort();
  if (signal) {
    if (signal.aborted) abortFromSignal();
    else signal.addEventListener('abort', abortFromSignal, { once: true });
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/agents/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authStore.getState().accessToken ? { Authorization: `Bearer ${authStore.getState().accessToken}` } : {}),
      },
      signal: controller.signal,
      body: JSON.stringify({
        query: cleanQuery,
        session_id: sessionId || 'default',
        target_agent: targetAgent || null,
        context: withStudentProfile(context),
      }),
    });

    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = typeof body?.detail === 'string' ? body.detail : JSON.stringify(body?.detail ?? '');
      } catch (_) {
        detail = '';
      }
      throw new Error(
        `O servidor respondeu com erro ${response.status}.${detail ? ` Detalhe: ${detail}` : ''}`,
      );
    }

    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error(
        `O pedido ao Coordenador Clínico excedeu o tempo limite (${Math.round(timeoutMs / 1000)}s). Tente novamente ou verifique se o Ollama está a responder.`,
      );
    }
    if (error instanceof TypeError) {
      throw new Error(networkErrorMessage());
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abortFromSignal);
  }
}

async function httpJson(path, options = {}) {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(authStore.getState().accessToken ? { Authorization: `Bearer ${authStore.getState().accessToken}` } : {}),
        ...(options.headers || {}),
      },
    });
    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = typeof body?.detail === 'string' ? body.detail : JSON.stringify(body?.detail ?? '');
      } catch (_) {
        detail = '';
      }
      throw new Error(`O servidor respondeu com erro ${response.status}.${detail ? ` Detalhe: ${detail}` : ''}`);
    }
    return await response.json();
  } catch (error) {
    if (error instanceof TypeError) throw new Error(networkErrorMessage());
    throw error;
  }
}

export async function askMultiAgentRealtime(options = {}) {
  const { onProgress, ...request } = options;

  // Until C0.3 defines an authenticated WebSocket handshake, use the
  // authenticated FastAPI HTTP contract instead of the legacy WS endpoint.
  // Streaming progress is temporarily unavailable in this compatibility path.
  return askMultiAgent(request);
}

export function getSessionHistory(sessionId) {
  return httpJson(`/api/agents/history/${encodeURIComponent(sessionId || 'default')}`, {
    method: 'GET',
  });
}

export function clearSessionHistory(sessionId) {
  return httpJson(`/api/agents/history/${encodeURIComponent(sessionId || 'default')}`, {
    method: 'DELETE',
  });
}
