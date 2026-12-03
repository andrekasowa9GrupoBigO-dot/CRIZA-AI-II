import './user-menu.css';
import { authStore } from '../../stores/auth/authStore.js';
import {
  getCurrentUser,
  getDisplayName,
  getUserAcademicSubtitle,
  getUserAvatarUrl,
  getUserInitials,
  logout,
} from '../../services/api/authService.js';

export function renderUserMenu(rootElement, router) {
  rootElement.innerHTML = `
    <div class="user-menu" data-user-menu>
      <button type="button" class="user-menu__trigger" data-user-trigger aria-expanded="false" aria-label="Abrir menu da conta">
        <span class="user-menu__avatar" data-user-avatar>
          <span class="user-menu__initials" data-user-initials>U</span>
          <img class="user-menu__photo" data-user-photo alt="Foto de perfil" hidden />
        </span>
      </button>
      <div class="user-menu__dropdown" data-user-dropdown hidden>
        <header class="user-menu__head">
          <span class="user-menu__head-avatar" data-drop-avatar>
            <span class="user-menu__initials" data-drop-initials>U</span>
            <img class="user-menu__photo" data-drop-photo alt="Foto de perfil" hidden />
          </span>
          <div><strong data-drop-name>Utilizador CRIZA</strong><small data-drop-course>Estudante</small></div>
        </header>
        <button type="button" data-user-route="/profile">Meu Perfil</button>
        <button type="button" data-user-route="/onboarding">Personalizar Estudo (Onboarding)</button>
        <button type="button" data-user-accounts>Gerir Contas</button>
        <button type="button" data-user-route="/settings">Definições</button>
        <button type="button" class="is-danger" data-user-logout>Terminar Sessão</button>
      </div>
    </div>`;

  const menu = rootElement.querySelector('[data-user-menu]');
  const trigger = rootElement.querySelector('[data-user-trigger]');
  const dropdown = rootElement.querySelector('[data-user-dropdown]');
  const abort = new AbortController();

  const applyAvatar = (initialsEl, photoEl, avatarUrl, initials) => {
    initialsEl.textContent = initials;
    if (avatarUrl) {
      photoEl.src = avatarUrl;
      photoEl.hidden = false;
      initialsEl.hidden = true;
    } else {
      photoEl.removeAttribute('src');
      photoEl.hidden = true;
      initialsEl.hidden = false;
    }
  };

  const sync = () => {
    const user = getCurrentUser() || authStore.getState().user || {};
    const displayName = getDisplayName(user) || String(user.name || user.email || 'Utilizador CRIZA');
    const course = getUserAcademicSubtitle(user);
    const avatarUrl = getUserAvatarUrl(user);
    const initials = getUserInitials(displayName, user.email);

    rootElement.querySelector('[data-drop-name]').textContent = displayName;
    rootElement.querySelector('[data-drop-course]').textContent = course;
    applyAvatar(
      rootElement.querySelector('[data-user-initials]'),
      rootElement.querySelector('[data-user-photo]'),
      avatarUrl,
      initials,
    );
    applyAvatar(
      rootElement.querySelector('[data-drop-initials]'),
      rootElement.querySelector('[data-drop-photo]'),
      avatarUrl,
      initials,
    );
  };

  const setOpen = (open) => {
    dropdown.hidden = !open;
    trigger.setAttribute('aria-expanded', String(Boolean(open)));
  };

  const navigate = (path) => {
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  };

  trigger.addEventListener('click', () => setOpen(dropdown.hidden));
  rootElement.querySelectorAll('[data-user-route]').forEach((button) => {
    button.addEventListener('click', () => { setOpen(false); navigate(button.dataset.userRoute); });
  });
  rootElement.querySelector('[data-user-accounts]').addEventListener('click', () => {
    setOpen(false);
    try { sessionStorage.setItem('criza.profile.section', 'accounts'); } catch (_) {}
    navigate('/profile');
  });
  rootElement.querySelector('[data-user-logout]').addEventListener('click', async () => {
    const token = authStore.getState().accessToken;
    if (token) { try { await logout(token); } catch (_) {} }
    else { await logout(); }
    authStore.clearSession();
    window.dispatchEvent(new CustomEvent('criza:user-changed'));
    setOpen(false);
    navigate('/auth');
  });
  document.addEventListener('pointerdown', (event) => {
    if (!menu.contains(event.target)) setOpen(false);
  }, { signal: abort.signal });
  window.addEventListener('criza:user-changed', sync, { signal: abort.signal });
  authStore.subscribe(sync);
  sync();

  return () => abort.abort();
}
