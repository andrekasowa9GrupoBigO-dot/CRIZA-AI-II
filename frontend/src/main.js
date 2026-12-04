import './styles/main.css';
import { themeStore } from './stores/theme/themeStore.js';
import { appStore } from './stores/application/appStore.js';
import { createRouter } from './router/router.js';
import { hydrateProfileFromBackend, initializeSupabaseSession } from './services/api/authService.js';
import { isSupabaseConfigured } from './services/api/supabaseClient.js';

const app = document.querySelector('#app');

themeStore.initialize();

if (isSupabaseConfigured) {
  initializeSupabaseSession()
    .then(() => hydrateProfileFromBackend())
    .catch((error) => {
      console.error('[CRIZA] Não foi possível restaurar a sessão Supabase:', error);
    });
} else {
  hydrateProfileFromBackend();
}

const router = createRouter(app);
router.start();

window.criza = Object.freeze({ themeStore, appStore, router });
