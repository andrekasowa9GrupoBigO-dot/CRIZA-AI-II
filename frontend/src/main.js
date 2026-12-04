import './styles/main.css';
import { themeStore } from './stores/theme/themeStore.js';
import { appStore } from './stores/application/appStore.js';
import { createRouter } from './router/router.js';
import { hydrateProfileFromBackend } from './services/api/authService.js';
import { initializeSupabaseAuth } from './services/api/supabaseAuthService.js';

async function bootstrap() {
  const app = document.querySelector('#app');
  themeStore.initialize();

  try {
    await initializeSupabaseAuth();
  } catch (error) {
    console.error('[CRIZA Auth] Supabase Auth não inicializado:', error);
  }

  hydrateProfileFromBackend();
  const router = createRouter(app);
  router.start();
  window.criza = Object.freeze({ themeStore, appStore, router });
}

bootstrap().catch((error) => {
  console.error('[CRIZA] Falha ao iniciar a aplicação:', error);
});
