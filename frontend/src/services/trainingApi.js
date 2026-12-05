import { API_BASE_URL } from '../config/env.js';
import { requireSupabase } from './api/supabaseClient.js';

const DEFAULT_TIMEOUT_MS = 120000;

async function authHeaders() {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) throw new Error(`Não foi possível recuperar a sessão Supabase: ${error.message}`);

  const token = data?.session?.access_token;
  if (!token) {
    throw new Error('Autenticação necessária. Inicie sessão novamente para utilizar a indexação RAG.');
  }

  return { Authorization: `Bearer ${token}` };
}

function networkErrorMessage() {
  return `Não foi possível contactar o servidor CRIZA em ${API_BASE_URL}. Confirme que o backend FastAPI está em execução na porta 8000.`;
}

function reportProgress(onProgress, percent, label) {
  if (typeof onProgress !== 'function') return;
  const value = Number(percent);
  const safePercent = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;
  onProgress({ percent: safePercent, label });
}

function parseErrorDetail(text) {
  try {
    const payload = JSON.parse(text);
    return typeof payload?.detail === 'string' ? payload.detail : JSON.stringify(payload?.detail ?? '');
  } catch (_) {
    return '';
  }
}

async function request(path, { body, headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS, ...rest } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;

  try {
    const authorization = await authHeaders();
    const finalHeaders = { ...authorization, ...headers };
    if (!isForm) finalHeaders['Content-Type'] = 'application/json';

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      body,
      headers: finalHeaders,
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = '';
      try {
        const payload = await response.json();
        detail = typeof payload?.detail === 'string' ? payload.detail : JSON.stringify(payload?.detail ?? '');
      } catch (_) {
        detail = '';
      }
      throw new Error(`O servidor respondeu com erro ${response.status}.${detail ? ` Detalhe: ${detail}` : ''}`);
    }

    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error(`O pedido excedeu o tempo limite (${Math.round(timeoutMs / 1000)}s). Tente novamente.`);
    }
    if (error instanceof TypeError) {
      throw new Error(networkErrorMessage());
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function getTrainingStats() {
  return request('/api/training/stats', { method: 'GET' });
}

export function ingestText({ agentName, sourceTitle, content, onProgress = null }) {
  reportProgress(onProgress, 8, 'A preparar o texto para indexação...');
  const ticker = typeof onProgress === 'function'
    ? setInterval(() => reportProgress(onProgress, 55, 'A gerar embeddings e indexar na base RAG...'), 400)
    : null;

  return request('/api/training/ingest-text', {
    method: 'POST',
    body: JSON.stringify({
      agent_name: agentName || 'global',
      source_title: sourceTitle,
      content,
    }),
  }).then((result) => {
    if (ticker) clearInterval(ticker);
    reportProgress(onProgress, 100, 'Concluído!');
    return result;
  }).catch((error) => {
    if (ticker) clearInterval(ticker);
    throw error;
  });
}

export async function ingestPdf({ agentName, file, sourceTitle = '', onProgress = null, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  const authorization = await authHeaders();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}/api/training/ingest-pdf`, true);
    xhr.timeout = timeoutMs;
    xhr.responseType = 'text';
    xhr.setRequestHeader('Authorization', authorization.Authorization);

    let indexing = 50;
    let ticker = null;

    const startIndexing = () => {
      if (ticker) return;
      reportProgress(onProgress, 50, 'A extrair e indexar conhecimento na base RAG...');
      ticker = setInterval(() => {
        indexing = Math.min(95, indexing + Math.max(1, (95 - indexing) * 0.12));
        reportProgress(onProgress, indexing, 'A indexar conhecimento na base RAG...');
      }, 350);
    };

    const finish = () => {
      if (ticker) clearInterval(ticker);
    };

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !(event.total > 0)) return;
      const loaded = Number(event.loaded) || 0;
      const total = Number(event.total) || 0;
      if (!(total > 0)) return;
      const percent = Math.min(50, Math.max(0, (loaded / total) * 50));
      reportProgress(onProgress, percent, `A enviar PDF (${Math.round(percent)}%)...`);
    };
    xhr.upload.onload = startIndexing;

    xhr.onload = () => {
      finish();
      if (xhr.status >= 200 && xhr.status < 300) {
        reportProgress(onProgress, 100, 'Concluído!');
        try {
          resolve(JSON.parse(xhr.responseText || '{}'));
        } catch (_) {
          reject(new Error('O servidor devolveu uma resposta inválida.'));
        }
        return;
      }
      const detail = parseErrorDetail(xhr.responseText || '');
      reject(new Error(`O servidor respondeu com erro ${xhr.status}.${detail ? ` Detalhe: ${detail}` : ''}`));
    };

    xhr.onerror = () => {
      finish();
      reject(new Error(networkErrorMessage()));
    };
    xhr.ontimeout = () => {
      finish();
      reject(new Error(`O envio do PDF excedeu o tempo limite (${Math.round(timeoutMs / 1000)}s). Tente novamente.`));
    };
    xhr.onabort = () => {
      finish();
      reject(new Error('Envio do PDF cancelado.'));
    };

    const form = new FormData();
    form.append('file', file);
    form.append('agent_name', agentName || 'global');
    if (sourceTitle) form.append('source_title', sourceTitle);
    xhr.send(form);
  });
}

export function getTrainingDocuments(agentName = null) {
  const query = agentName ? `?agent_name=${encodeURIComponent(agentName)}` : '';
  return request(`/api/training/documents${query}`, { method: 'GET' });
}

export function deleteTrainingDocument(sourceTitle, agentName = null) {
  const params = new URLSearchParams({ source_title: String(sourceTitle ?? '') });
  if (agentName) params.set('agent_name', agentName);
  return request(`/api/training/documents?${params.toString()}`, { method: 'DELETE' });
}

export function sendAgentFeedback({
  sessionId,
  agentName,
  userQuery,
  agentResponse,
  rating,
  correctedResponse = null,
}) {
  return request('/api/training/feedback', {
    method: 'POST',
    body: JSON.stringify({
      session_id: sessionId || 'default',
      agent_name: agentName || 'global',
      user_query: userQuery,
      agent_response: agentResponse,
      rating,
      corrected_response: correctedResponse,
    }),
  });
}
