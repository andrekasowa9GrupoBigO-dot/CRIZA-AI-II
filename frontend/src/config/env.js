const DEFAULT_API_BASE_URL = import.meta.env?.VITE_API_URL || (import.meta.env?.DEV ? 'http://127.0.0.1:8000' : (typeof window !== 'undefined' ? window.location.origin : ''));

function trimTrailingSlash(value) {
  return String(value || '').replace(/\/+$/, '');
}

function toWebSocketUrl(value) {
  return String(value || '')
    .replace(/^http:/i, 'ws:')
    .replace(/^https:/i, 'wss:');
}

export const API_BASE_URL = trimTrailingSlash(
  import.meta.env?.VITE_API_URL || DEFAULT_API_BASE_URL,
);

export const WS_BASE_URL = trimTrailingSlash(
  import.meta.env?.VITE_WS_URL || toWebSocketUrl(API_BASE_URL),
);
