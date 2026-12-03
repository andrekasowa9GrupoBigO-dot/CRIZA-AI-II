import { appStore } from '../../stores/application/appStore.js';
import { themeStore } from '../../stores/theme/themeStore.js';
import { authStore } from '../../stores/auth/authStore.js';
import {
  getCurrentUser,
  getDisplayName,
  getUserAcademicSubtitle,
  getUserAvatarUrl,
  getUserInitials,
  logout,
} from '../../services/api/authService.js';

const icons = {
  dashboard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13h6V4H4v9Zm10 7h6v-9h-6v9ZM4 20h6v-3H4v3Zm10-16v5h6V4h-6Z"/></svg>',
  assistant: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2Z"/></svg>',
  agents: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/></svg>',
  laboratory: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v6l-5 9c-.8 1.5.2 3 2 3h12c1.8 0 2.8-1.5 2-3l-5-9V3M7 15h10M8 3h8"/></svg>',
  clinicalCases: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v3H7zM9 6v12a3 3 0 0 0 3 3h3a3 3 0 0 0 3-3V6M9 12h6M12 9v6"/></svg>',
  academy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9l9-5 9 5-9 5-9-5Zm4 3v5c3 2 7 2 10 0v-5"/></svg>',
  library: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM8 4v16M12 4v16M16 4v16"/></svg>',
  progress: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',
  history: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  research: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 10.5h5M10.5 8v5"/></svg>',
  integrations: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 12h4l4-7h2M11 12l4 7h2"/></svg>',
  about: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7.5h.01"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4"/><path d="M4.5 21c0-4.3 3.2-7 7.5-7s7.5 2.7 7.5 7"/></svg>',
  studyProfile: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M9 10h6M9 7h6"/></svg>',
  switchAccount: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  logout: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>',
  chevronUp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>',
};

export const navigationGroups = [
  {
    label: 'Núcleo IA',
    items: [
      { path: '/', label: 'Início', short: 'Início', icon: icons.dashboard, match: ['/', '/dashboard'] },
      { path: '/assistant', label: 'Assistente', short: 'Assistente', icon: icons.assistant },
      { path: '/agents', label: 'Agentes', short: 'Agentes', icon: icons.agents },
    ],
  },
  {
    label: 'Estudo & Prática',
    items: [
      { path: '/laboratory', label: 'Laboratório 3D', short: 'Lab', icon: icons.laboratory },
      { path: '/clinical-cases', label: 'Casos Clínicos', short: 'Casos', icon: icons.clinicalCases },
      { path: '/academy', label: 'Academia', short: 'Academia', icon: icons.academy },
    ],
  },
  {
    label: 'Conhecimento',
    items: [
      { path: '/library', label: 'Biblioteca', short: 'Biblioteca', icon: icons.library },
    ],
  },
  {
    label: 'Sistema',
    items: [
      { path: '/progress', label: 'Progresso', short: 'Progresso', icon: icons.progress },
      { path: '/settings', label: 'Definições', short: 'Definições', icon: icons.settings },
      { path: '/about', label: 'Sobre o CRIZA', short: 'Sobre', icon: icons.about },
    ],
  },
];

export const navigationItems = navigationGroups.flatMap((group) => group.items);

const primaryMobilePaths = ['/', '/assistant', '/agents', '/laboratory', '/clinical-cases'];

let activeNavAbort = null;

export function renderNavigation(rootElement, router, currentPath) {
  if (activeNavAbort) activeNavAbort.abort();
  activeNavAbort = new AbortController();
  const { signal } = activeNavAbort;

  const isActive = (item) => (item.match || [item.path]).includes(currentPath);
  const primaryMobileItems = navigationItems.filter((item) => primaryMobilePaths.includes(item.path));
  const secondaryMobileItems = navigationItems.filter((item) => !primaryMobilePaths.includes(item.path));

  rootElement.innerHTML = `
    <aside class="app-sidebar" aria-label="Navegação principal">
      <button class="sidebar-toggle" type="button" aria-label="Alternar barra lateral">‹</button>
      <a class="brand" href="/" data-route="/"><span class="brand-mark"><img class="brand-mark__img" src="/criza-logo.png" alt="Logótipo CRIZA AI" /></span><span class="brand-name">CRIZA <span>AI</span></span></a>
      <nav class="sidebar-nav">
        ${navigationGroups.map((group) => `
          <div class="nav-group">
            <p class="nav-group__label">${group.label.toUpperCase()}</p>
            ${group.items.map((item) => `<a class="nav-item ${isActive(item) ? 'is-active' : ''}" href="${item.path}" data-route="${item.path}" title="${item.label}"><span class="nav-icon">${item.icon}</span><span class="nav-label">${item.label}</span></a>`).join('')}
          </div>`).join('')}
      </nav>
      <div class="theme-picker" aria-label="Selecionar tema"><button type="button" data-theme-choice="light" title="Tema claro" aria-label="Tema claro">☀</button><button type="button" data-theme-choice="dark" title="Tema escuro" aria-label="Tema escuro">☾</button><button type="button" data-theme-choice="system" title="Tema do sistema" aria-label="Tema do sistema">◐</button></div>
      <div class="sidebar-account" data-sidebar-account>
        <button type="button" class="sidebar-account__trigger" data-account-trigger aria-expanded="false" aria-haspopup="menu" aria-label="Abrir menu da conta">
          <span class="sidebar-account__avatar" data-account-avatar>${icons.user}</span>
          <span class="sidebar-account__text"><strong data-account-name>Utilizador CRIZA</strong><small data-account-role>Estudante de Medicina</small></span>
          <span class="sidebar-account__chevron" aria-hidden="true">${icons.chevronUp}</span>
        </button>
        <div class="sidebar-account__menu" data-account-menu role="menu" aria-label="Opções da conta" hidden>
          <div class="sidebar-account__menu-head">
            <span class="sidebar-account__avatar sidebar-account__avatar--sm" data-account-menu-avatar>${icons.user}</span>
            <div class="sidebar-account__menu-meta">
              <strong data-account-menu-name>Utilizador CRIZA</strong>
              <small data-account-menu-sub>Estudante de Medicina</small>
            </div>
          </div>
          <button type="button" role="menuitem" data-account-route="/profile">
            <span class="sidebar-account__menu-icon">${icons.user}</span>
            <span>Meu Perfil</span>
          </button>
          <button type="button" role="menuitem" data-account-route="/onboarding">
            <span class="sidebar-account__menu-icon">${icons.studyProfile}</span>
            <span>Rever Perfil de Estudo</span>
          </button>
          <button type="button" role="menuitem" data-account-auth>
            <span class="sidebar-account__menu-icon">${icons.switchAccount}</span>
            <span>Trocar Conta / Criar Nova</span>
          </button>
          <div class="sidebar-account__divider" role="separator"></div>
          <button type="button" role="menuitem" class="is-danger" data-account-logout>
            <span class="sidebar-account__menu-icon">${icons.logout}</span>
            <span>Terminar Sessão</span>
          </button>
        </div>
      </div>
    </aside>
    <nav class="mobile-nav" aria-label="Navegação móvel">
      ${primaryMobileItems.map((item) => `<a href="${item.path}" data-route="${item.path}" class="${isActive(item) ? 'is-active' : ''}"><span>${item.icon}</span><small>${item.short}</small></a>`).join('')}
      <button type="button" class="more-button" aria-expanded="false" aria-controls="mobile-more"><span>${icons.integrations}</span><small>Mais</small></button>
    </nav>
    <div class="mobile-drawer__backdrop" data-mobile-backdrop hidden></div>
    <div class="mobile-drawer" id="mobile-more" aria-hidden="true">
      <div class="mobile-drawer__head">
        <div class="mobile-drawer__brand"><img src="/criza-logo.png" alt="Logótipo CRIZA AI" /><strong>CRIZA <span>AI</span></strong></div>
        <button type="button" class="mobile-drawer__close" data-mobile-close aria-label="Fechar menu">×</button>
      </div>
      <div class="mobile-drawer__account">
        <span class="sidebar-account__avatar sidebar-account__avatar--sm" data-mobile-account-avatar>${icons.user}</span>
        <div class="mobile-drawer__account-meta">
          <strong data-mobile-account-name>Utilizador CRIZA</strong>
          <small data-mobile-account-sub>Estudante de Medicina</small>
        </div>
      </div>
      <div class="mobile-drawer__links">
        ${secondaryMobileItems.map((item) => `<a href="${item.path}" data-route="${item.path}" class="${isActive(item) ? 'is-active' : ''}"><span>${item.icon}</span>${item.label}</a>`).join('')}
      </div>
      <div class="mobile-drawer__section">
        <button type="button" data-mobile-route="/profile"><span>${icons.user}</span>Meu Perfil</button>
        <button type="button" data-mobile-route="/onboarding"><span>${icons.studyProfile}</span>Rever Perfil de Estudo</button>
        <button type="button" data-mobile-route="/auth"><span>${icons.switchAccount}</span>Trocar Conta / Criar Nova</button>
        <button type="button" class="is-danger" data-account-logout><span>${icons.logout}</span>Terminar Sessão</button>
      </div>
      <div class="theme-picker mobile-theme-picker" aria-label="Selecionar tema"><button type="button" data-theme-choice="light">Claro</button><button type="button" data-theme-choice="dark">Escuro</button><button type="button" data-theme-choice="system">Sistema</button></div>
    </div>`;

  rootElement.querySelectorAll('[data-route]').forEach((link) => {
    link.dataset.routerBound = 'true';
    link.addEventListener('click', (event) => { event.preventDefault(); router.navigate(link.dataset.route); });
  });
  rootElement.querySelector('.sidebar-toggle')?.addEventListener('click', () => appStore.toggleSidebar());

  const syncThemeButtons = () => {
    const preference = themeStore.getState().preference;
    rootElement.querySelectorAll('[data-theme-choice]').forEach((button) => {
      const selected = button.dataset.themeChoice === preference;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  };
  rootElement.querySelectorAll('[data-theme-choice]').forEach((button) => button.addEventListener('click', () => {
    themeStore.setPreference(button.dataset.themeChoice);
    themeStore.initialize();
    syncThemeButtons();
  }));
  syncThemeButtons();

  const moreButton = rootElement.querySelector('.more-button');
  const drawer = rootElement.querySelector('.mobile-drawer');
  const mobileBackdrop = rootElement.querySelector('[data-mobile-backdrop]');
  const setDrawerOpen = (open) => {
    const next = Boolean(open);
    drawer?.classList.toggle('is-open', next);
    drawer?.setAttribute('aria-hidden', String(!next));
    moreButton?.setAttribute('aria-expanded', String(next));
    if (mobileBackdrop) mobileBackdrop.hidden = !next;
  };

  moreButton?.addEventListener('click', () => {
    setDrawerOpen(!drawer?.classList.contains('is-open'));
  });
  mobileBackdrop?.addEventListener('click', () => setDrawerOpen(false));
  rootElement.querySelector('[data-mobile-close]')?.addEventListener('click', () => setDrawerOpen(false));
  drawer?.querySelectorAll('[data-route]').forEach((link) => link.addEventListener('click', () => setDrawerOpen(false)));
  drawer?.querySelectorAll('[data-mobile-route]').forEach((button) => {
    button.addEventListener('click', () => {
      setDrawerOpen(false);
      router.navigate(button.dataset.mobileRoute);
    });
  });

  const accountTrigger = rootElement.querySelector('[data-account-trigger]');
  const accountMenu = rootElement.querySelector('[data-account-menu]');
  const accountAvatar = rootElement.querySelector('[data-account-avatar]');
  const accountMenuAvatar = rootElement.querySelector('[data-account-menu-avatar]');
  const mobileAccountAvatar = rootElement.querySelector('[data-mobile-account-avatar]');
  const setAccountOpen = (open) => {
    accountMenu.hidden = !open;
    accountTrigger.setAttribute('aria-expanded', String(Boolean(open)));
  };
  const renderAvatarInto = (container, photo, initials, name) => {
    if (!container) return;
    if (photo) {
      const img = document.createElement('img');
      img.src = photo;
      img.alt = `Fotografia de ${name}`;
      container.replaceChildren(img);
    } else {
      const span = document.createElement('span');
      span.className = 'sidebar-account__initials';
      span.textContent = initials;
      container.replaceChildren(span);
    }
  };
  const syncAccount = () => {
    const user = getCurrentUser() || authStore.getState().user || {};
    const name = getDisplayName(user) || String(user.name || user.email || 'Utilizador CRIZA');
    const role = getUserAcademicSubtitle(user);
    const photo = getUserAvatarUrl(user);
    const initials = getUserInitials(name, user.email);

    rootElement.querySelector('[data-account-name]').textContent = name;
    rootElement.querySelector('[data-account-role]').textContent = role;
    const menuNameEl = rootElement.querySelector('[data-account-menu-name]');
    const menuSubEl = rootElement.querySelector('[data-account-menu-sub]');
    if (menuNameEl) menuNameEl.textContent = name;
    if (menuSubEl) menuSubEl.textContent = user.email || role;

    const mobNameEl = rootElement.querySelector('[data-mobile-account-name]');
    const mobSubEl = rootElement.querySelector('[data-mobile-account-sub]');
    if (mobNameEl) mobNameEl.textContent = name;
    if (mobSubEl) mobSubEl.textContent = user.email || role;

    renderAvatarInto(accountAvatar, photo, initials, name);
    renderAvatarInto(accountMenuAvatar, photo, initials, name);
    renderAvatarInto(mobileAccountAvatar, photo, initials, name);
  };
  accountTrigger.addEventListener('click', () => setAccountOpen(accountMenu.hidden));
  rootElement.querySelectorAll('[data-account-route]').forEach((button) => {
    button.addEventListener('click', () => { setAccountOpen(false); router.navigate(button.dataset.accountRoute); });
  });
  rootElement.querySelector('[data-account-auth]').addEventListener('click', () => { setAccountOpen(false); router.navigate('/auth'); });
  rootElement.querySelectorAll('[data-account-logout]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await logout();
      authStore.clearSession();
      setAccountOpen(false);
      setDrawerOpen(false);
      router.navigate('/auth');
    });
  });
  document.addEventListener('pointerdown', (event) => {
    if (!rootElement.querySelector('[data-sidebar-account]')?.contains(event.target)) setAccountOpen(false);
  }, { signal });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!accountMenu.hidden) {
        setAccountOpen(false);
        accountTrigger.focus();
      }
      if (drawer?.classList.contains('is-open')) {
        setDrawerOpen(false);
        moreButton?.focus();
      }
    }
  }, { signal });
  window.addEventListener('criza:user-changed', syncAccount, { signal });
  const unsubscribeAuth = authStore.subscribe(syncAccount);
  signal.addEventListener('abort', () => unsubscribeAuth?.(), { once: true });
  syncAccount();
}

export function applyNavigationState(sidebarElement) { if (sidebarElement) sidebarElement.classList.toggle('is-collapsed', appStore.getState().sidebarCollapsed); }
