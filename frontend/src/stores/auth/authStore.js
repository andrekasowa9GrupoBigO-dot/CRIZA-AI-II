import { Store } from '../Store.js';

const STORAGE_KEY = 'criza_auth_session';

// Supabase SDK owns durable session storage and refresh; this store is memory-only.
function clearLegacySession() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
}

class AuthStore extends Store {
  constructor() {
    clearLegacySession();
    super({ isAuthenticated: false, user: null, accessToken: null, isLoading: false, error: null });
  }

  setSession(session) {
    const normalized = session ? {
      accessToken: session.accessToken || session.access_token || null,
      user: session.user || null,
    } : null;
    clearLegacySession();
    this.setState({
      isAuthenticated: Boolean(normalized?.accessToken),
      accessToken: normalized?.accessToken || null,
      user: normalized?.user || null,
      error: null,
    });
  }

  setLoading(isLoading) { this.setState({ isLoading: Boolean(isLoading) }); }
  setError(error) { this.setState({ error: error ? String(error.message || error) : null }); }

  clearSession() {
    clearLegacySession();
    this.setState({ isAuthenticated: false, accessToken: null, user: null, error: null });
  }
}

export const authStore = new AuthStore();
