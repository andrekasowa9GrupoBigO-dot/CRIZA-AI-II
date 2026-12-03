import { Store } from '../Store.js';

function detectPlatform() {
  if (window.__TAURI_INTERNALS__) return 'desktop';
  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return 'mobile';
  return 'web';
}

class AppStore extends Store {
  constructor() {
    super({
      sidebarCollapsed: false,
      platform: detectPlatform(),
      isLoading: false,
      error: null,
    });
  }

  toggleSidebar() {
    this.setState((state) => ({ sidebarCollapsed: !state.sidebarCollapsed }));
  }

  setLoading(isLoading) {
    this.setState({ isLoading });
  }

  setError(error) {
    this.setState({ error });
  }
}

export const appStore = new AppStore();
