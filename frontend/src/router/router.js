import { routes, routeAliases } from './routes.js';
import { renderMainLayout } from '../layouts/MainLayout/index.js';
import { renderAuthLayout } from '../layouts/AuthLayout/index.js';
import { getCurrentUser } from '../services/api/authService.js';
import { authStore } from '../stores/auth/authStore.js';

export class NativeRouter {
  constructor(rootElement) {
    this.rootElement = rootElement;
    this.currentPath = null;
    this.currentCleanup = null;
    this.currentPageRoot = null;
  }

  cleanupCurrentPage() {
    if (typeof this.currentCleanup === 'function') {
      try {
        this.currentCleanup();
      } catch (_) {}
      this.currentCleanup = null;
    }
    if (typeof this.currentPageRoot?._crizaAbortAssistant === 'function') {
      try {
        this.currentPageRoot._crizaAbortAssistant();
      } catch (_) {}
    }
    this.currentPageRoot = null;
  }

  normalizePath(pathname) {
    const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    return routeAliases[normalized] || normalized;
  }

  navigate(path, { replace = false } = {}) {
    const target = this.normalizePath(path);
    if (replace) history.replaceState({}, '', target);
    else history.pushState({}, '', target);
    this.render(target);
  }

  async render(pathname = window.location.pathname) {
    const path = this.normalizePath(pathname);
    if (path !== pathname) history.replaceState({}, '', path);

    const storedUser = getCurrentUser();
    const user = authStore.getState().isAuthenticated ? storedUser : null;
    const authPaths = ['/auth', '/login', '/register'];
    const isPublicPath = path === '/' || path === '/landing' || authPaths.includes(path);

    if (!user && !isPublicPath) {
      history.replaceState({}, '', '/auth');
      return this.render('/auth');
    }
    if (user && !user.onboarding?.completed && path !== '/onboarding' && path !== '/landing') {
      history.replaceState({}, '', '/onboarding');
      return this.render('/onboarding');
    }
    if (user?.onboarding?.completed && authPaths.includes(path)) {
      history.replaceState({}, '', '/');
      return this.render('/');
    }

    this.cleanupCurrentPage();
    this.currentPath = path;
    const effectivePath = !user && path === '/' ? '/landing' : path;
    const route = routes[effectivePath];

    if (!route) {
      document.title = '404 — CRIZA';
      this.rootElement.innerHTML = `
        <main class="container p-8">
          <section class="card p-8">
            <h1>404</h1>
            <p class="mt-4">Página não encontrada.</p>
            <button type="button" class="button button-accent mt-6" data-route="/dashboard">Voltar ao painel</button>
          </section>
        </main>`;
      this.bindLinks();
      return;
    }

    document.title = effectivePath === '/landing' ? route.title : `${route.title} — CRIZA`;

    try {
      const module = await this.loadRouteModule(route);
      const renderPage = module.default || module.render;
      if (typeof renderPage !== 'function') throw new Error('Vista sem função de renderização');

      const pageRoot = document.createElement('div');
      const maybeCleanup = renderPage(pageRoot);
      this.currentPageRoot = pageRoot;
      this.currentCleanup = typeof maybeCleanup === 'function' ? maybeCleanup : null;

      if (route.layout === 'AuthLayout') {
        renderAuthLayout(this.rootElement, pageRoot);
      } else if (route.layout === 'OnboardingLayout' || route.layout === 'LandingLayout') {
        this.rootElement.innerHTML = '';
        this.rootElement.append(pageRoot);
      } else {
        renderMainLayout(this.rootElement, this, pageRoot);
      }
    } catch (error) {
      console.error('[Router] Falha ao carregar a vista:', route.title, error);
      this.cleanupCurrentPage();
      this.rootElement.innerHTML = `
        <main class="container p-8">
          <section class="card p-8">
            <h1>${route.title}</h1>
            <p class="mt-4">Não foi possível carregar esta vista devido a uma falha momentânea de rede.</p>
            <div class="mt-6" style="display:flex;gap:0.75rem;flex-wrap:wrap;">
              <button type="button" class="button button-accent" data-retry-route>Tentar novamente</button>
              <button type="button" class="button" data-route="/dashboard">Voltar ao painel</button>
            </div>
          </section>
        </main>`;
      this.rootElement.querySelector('[data-retry-route]')?.addEventListener('click', () => {
        this.render(effectivePath);
      });
    }

    this.bindLinks();
  }

  async loadRouteModule(route) {
    try {
      return await route.loader();
    } catch (firstErr) {
      const msg = String(firstErr?.message || '');
      const isFetchFailure = firstErr instanceof TypeError || /failed to fetch|importing a module script failed|dynamically imported module/i.test(msg);
      if (!isFetchFailure) throw firstErr;

      await new Promise((resolve) => setTimeout(resolve, 300));
      try {
        return await route.loader();
      } catch (secondErr) {
        if (import.meta.env?.DEV && route.devPath) {
          return import(/* @vite-ignore */ `${route.devPath}?t=${Date.now()}`);
        }
        throw secondErr;
      }
    }
  }

  bindLinks() {
    this.rootElement.querySelectorAll('[data-route]').forEach((element) => {
      if (element.dataset.routerBound) return;
      element.dataset.routerBound = 'true';
      element.addEventListener('click', (event) => {
        event.preventDefault();
        this.navigate(element.dataset.route);
      });
    });
  }

  start() {
    window.addEventListener('popstate', () => this.render(window.location.pathname));
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-route]');
      if (!link) return;
      event.preventDefault();
      this.navigate(link.dataset.route);
    });
    this.render();
  }
}

export function createRouter(rootElement) {
  return new NativeRouter(rootElement);
}
