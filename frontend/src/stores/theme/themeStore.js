import { Store } from '../Store.js';

const storageKey = 'criza-theme';
const mediaQuery = '(prefers-color-scheme: dark)';

function readStoredPreference() {
  try {
    const stored = localStorage.getItem(storageKey);
    return ['dark', 'light', 'system'].includes(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

function resolveTheme(preference) {
  if (preference === 'system') {
    return window.matchMedia(mediaQuery).matches ? 'dark' : 'light';
  }
  return preference;
}

class ThemeStore extends Store {
  constructor() {
    const preference = readStoredPreference();
    super({ preference, theme: resolveTheme(preference) });
    this.systemMedia = window.matchMedia(mediaQuery);
    this.systemChangeHandler = (event) => {
      if (this.getState().preference === 'system') {
        this.applyTheme(event.matches ? 'dark' : 'light');
      }
    };
    this.systemMedia.addEventListener?.('change', this.systemChangeHandler);
  }

  setPreference(preference) {
    if (!['dark', 'light', 'system'].includes(preference)) return;
    try {
      localStorage.setItem(storageKey, preference);
    } catch {
      // Storage may be unavailable; in-memory state remains usable.
    }
    this.setState({ preference, theme: resolveTheme(preference) });
  }

  applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    this.setState({ theme: resolved });
  }

  initialize() {
    this.applyTheme(resolveTheme(this.getState().preference));
  }
}

export const themeStore = new ThemeStore();
