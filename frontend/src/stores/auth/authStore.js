import { Store } from '../Store.js';

const STORAGE_KEY = 'criza_auth_session';

function readSession() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

function writeSession(session) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch (_) {
    /* localStorage indisponível */
  }
}

class AuthStore extends Store {
  constructor() {
    const session = readSession();
    super({
      isAuthenticated: Boolean(session?.accessToken),
      user: session?.user || null,
      accessToken: session?.accessToken || null,
      isLoading: false,
      error: null,
    });
  }

  setSession(session) {
    const normalized = session
      ? {
          accessToken: session.accessToken || session.access_token || null,
          user: session.user || null,
        }
      : null;
    writeSession(normalized);
    this.setState({
      isAuthenticated: Boolean(normalized?.accessToken),
      accessToken: normalized?.accessToken || null,
      user: normalized?.user || null,
      error: null,
    });
  }

  setLoading(isLoading) {
    this.setState({ isLoading: Boolean(isLoading) });
  }

  setError(error) {
    this.setState({ error: error ? String(error.message || error) : null });
  }

  clearSession() {
    writeSession(null);
    this.setState({
      isAuthenticated: false,
      accessToken: null,
      user: null,
      error: null,
    });
  }
}

export const authStore = new AuthStore();
