import { API_BASE_URL } from '../config/env.js';
import { getCurrentUser } from './api/authService.js';

const DEVICE_USER_KEY = 'criza_clinical_user_id';
const ACTIVE_SESSION_KEY = 'criza_active_clinical_session';

export function resolveClinicalUserId() {
  const user = getCurrentUser();
  if (user?.id && user.id !== 'demo') return String(user.id);
  try {
    let existing = localStorage.getItem(DEVICE_USER_KEY);
    if (!existing) {
      existing = `student-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_USER_KEY, existing);
    }
    return existing;
  } catch (_) {
    return 'default-student';
  }
}

export function getSavedActiveSessionId() {
  try {
    return sessionStorage.getItem(ACTIVE_SESSION_KEY) || '';
  } catch (_) {
    return '';
  }
}

export function setSavedActiveSessionId(sessionId) {
  try {
    if (sessionId) sessionStorage.setItem(ACTIVE_SESSION_KEY, String(sessionId));
    else sessionStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch (_) {
    // ignore storage limits
  }
}

async function clinicalRequest(path, options = {}) {
  const userId = resolveClinicalUserId();
  const timeoutMs = Number(options.timeoutMs) || (path.includes('/tutor') || path.includes('/finalize') ? 25000 : 12000);
  const url = `${API_BASE_URL}${path}`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Criza-User-Id': userId,
          ...(options.headers || {}),
        },
      });
      clearTimeout(timer);

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.detail || `Erro HTTP ${response.status}`);
      }
      return payload;
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err?.name === 'AbortError';
      const isNetwork = err instanceof TypeError || /failed to fetch|network/i.test(String(err?.message || ''));
      if (attempt === 0 && isNetwork && !isAbort) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        continue;
      }
      if (isAbort) {
        throw new Error('O pedido demorou demasiado tempo a responder. Tente novamente.');
      }
      if (isNetwork) {
        throw new Error('Falha de ligação ao servidor CRIZA. Verifique a ligação e tente novamente.');
      }
      throw err;
    }
  }
  throw new Error('Não foi possível concluir o pedido clínico.');
}

export function fetchClinicalCases(filters = {}) {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.specialty && filters.specialty !== 'Todas') params.set('specialty', filters.specialty);
  if (filters.difficulty && filters.difficulty !== 'Todos') params.set('difficulty', filters.difficulty);
  if (filters.status && filters.status !== 'Todos') params.set('status', filters.status);
  if (filters.duration && filters.duration !== 'Todas') params.set('duration', filters.duration);
  if (filters.bookmarked) params.set('bookmarked', 'true');
  const qs = params.toString();
  return clinicalRequest(`/api/clinical/cases${qs ? `?${qs}` : ''}`);
}

export function fetchClinicalCaseDetails(caseId) {
  return clinicalRequest(`/api/clinical/cases/${encodeURIComponent(caseId)}`);
}

export function startClinicalSession({ caseId, mode = 'simulation', challengeMinutes = null, forceNew = false }) {
  return clinicalRequest('/api/clinical/sessions', {
    method: 'POST',
    body: JSON.stringify({
      case_id: caseId,
      mode,
      challenge_minutes: challengeMinutes,
      force_new: forceNew,
    }),
  });
}

export function fetchUserClinicalSessions() {
  return clinicalRequest('/api/clinical/sessions');
}

export function fetchClinicalSession(sessionId) {
  return clinicalRequest(`/api/clinical/sessions/${encodeURIComponent(sessionId)}`);
}

export function investigateClinicalSession(sessionId, payload) {
  return clinicalRequest(`/api/clinical/sessions/${encodeURIComponent(sessionId)}/investigate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function orderClinicalExam(sessionId, examId) {
  return clinicalRequest(`/api/clinical/sessions/${encodeURIComponent(sessionId)}/exams`, {
    method: 'POST',
    body: JSON.stringify({ exam_id: examId }),
  });
}

export function updateClinicalStage(sessionId, payload) {
  return clinicalRequest(`/api/clinical/sessions/${encodeURIComponent(sessionId)}/stage`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function askClinicalTutor(sessionId, { message, targetAgent = '' }) {
  return clinicalRequest(`/api/clinical/sessions/${encodeURIComponent(sessionId)}/tutor`, {
    method: 'POST',
    body: JSON.stringify({ message, target_agent: targetAgent || undefined }),
  });
}

export function finalizeClinicalSession(sessionId, payload = {}) {
  return clinicalRequest(`/api/clinical/sessions/${encodeURIComponent(sessionId)}/finalize`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchClinicalPerformance() {
  return clinicalRequest('/api/clinical/performance');
}

export function toggleClinicalBookmark(caseId) {
  return clinicalRequest(`/api/clinical/bookmarks/${encodeURIComponent(caseId)}`, {
    method: 'POST',
  });
}
