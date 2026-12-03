const SESSION_STORAGE_KEY = 'criza_session_id';

export function createSessionId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `criza-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function resolveSessionId() {
  try {
    let sessionId = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!sessionId) {
      sessionId = createSessionId();
      localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
    }
    return sessionId;
  } catch (_) {
    return createSessionId();
  }
}

export function storeSessionId(sessionId) {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  } catch (_) {}
}
