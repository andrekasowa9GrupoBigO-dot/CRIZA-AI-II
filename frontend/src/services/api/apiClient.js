import { API_BASE_URL } from '../../config/env.js';
import { authStore } from '../../stores/auth/authStore.js';

export const API_URL = API_BASE_URL;

export async function apiRequest(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 45000);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(authStore.getState().accessToken ? { Authorization: `Bearer ${authStore.getState().accessToken}` } : {}),
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      let detail = `API HTTP ${response.status}`;
      try {
        const body = await response.json();
        if (body?.detail) detail = body.detail;
        else if (body?.message) detail = body.message;
      } catch (_) {}
      throw new Error(detail);
    }
    return await response.json();
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('O pedido ao servidor excedeu o tempo limite. Tente novamente.');
    }
    if (err instanceof TypeError) {
      throw new Error('Não foi possível estabelecer ligação ao servidor CRIZA.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
