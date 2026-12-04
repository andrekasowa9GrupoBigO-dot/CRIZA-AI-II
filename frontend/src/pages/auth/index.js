import './auth.css';
import { registerAccount, loginAccount, loginWithGoogleSimulated } from '../../services/api/supabaseAuthService.js';
import { authStore } from '../../stores/auth/authStore.js';

const GOOGLE_ACCOUNTS = [
  { name: 'Dra. Ana Ribeiro', email: 'ana.ribeiro@gmail.com' },
  { name: 'Dr. Miguel Santos', email: 'miguel.santos@gmail.com' },
];

export default function renderAuth(rootElement) {
  let mode = window.location.pathname === '/register' ? 'register' : 'login';
  let passwordVisible = false;

  rootElement.innerHTML = `
    <div class="auth-page">
      <aside class="auth-showcase" aria-label="Apresentação CRIZA AI">
        <div class="auth-showcase__glow" aria-hidden="true"></div>
        <div class="auth-showcase__grid" aria-hidden="true"></div>

        <div class="auth-showcase__inner">
          <div class="auth-holo" aria-hidden="true">
            <div class="auth-holo__ring auth-holo__ring--outer"></div>
            <div class="auth-holo__ring auth-holo__ring--inner"></div>
            <div class="auth-holo__core">
              <img src="/criza-logo.png" alt="" />
            </div>
          </div>

          <div class="auth-showcase__copy">
            <h1 class="auth-showcase__headline" data-showcase-title>
              Bem-vindo ao teu <span>espaço clínico.</span>
            </h1>
            <p class="auth-showcase__lead" data-showcase-subtitle>
              Acede aos teus agentes médicos, casos clínicos e laboratório 3D.
            </p>
          </div>
        </div>
      </aside>

      <section class="auth-form-pane" aria-label="Autenticação">
        <div class="auth-form-pane__glow" aria-hidden="true"></div>
        <a class="auth-back-link" href="/landing" data-route="/landing">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></svg>
          <span>Página inicial</span>
        </a>

        <section class="auth-card">
          <div class="auth-brand-lockup auth-card__brand">
            <img class="auth-brand-logo" src="/criza-logo.png" alt="Logótipo CRIZA AI" />
            <span class="auth-brand-name">CRIZA <span>AI</span></span>
          </div>
          <header class="auth-card__header">
            <h2 data-card-title>Bem-vindo de volta</h2>
            <p class="auth-subtitle" data-card-subtitle>Aceda à sua conta para continuar os seus estudos e simulações clínicas.</p>
          </header>

          <button type="button" class="auth-google" data-google-open>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4Z"/>
              <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1a5.9 5.9 0 0 1-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"/>
              <path fill="#FBBC05" d="M6.4 14A6 6 0 0 1 6.1 12c0-.7.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z"/>
              <path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.4L6.4 10A5.9 5.9 0 0 1 12 6Z"/>
            </svg>
            <span>Continuar com Google</span>
          </button>

          <div class="auth-divider" role="separator"><span>ou continue com e-mail</span></div>

          <div class="auth-tabs" role="tablist" aria-label="Modo de autenticação" data-auth-tabs>
            <span class="auth-tabs__indicator" aria-hidden="true"></span>
            <button type="button" class="is-active" data-auth-tab="login" role="tab" aria-selected="true">Entrar</button>
            <button type="button" data-auth-tab="register" role="tab" aria-selected="false">Criar Conta</button>
          </div>

          <form class="auth-form" data-auth-form novalidate>
            <div class="auth-field" data-name-field hidden>
              <label for="auth-name">Nome completo</label>
              <div class="auth-input-wrap">
                <span class="auth-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>
                </span>
                <input id="auth-name" type="text" name="name" autocomplete="name" placeholder="Ex.: Dra. Sofia Almeida" />
              </div>
            </div>

            <div class="auth-field">
              <label for="auth-email">E-mail</label>
              <div class="auth-input-wrap">
                <span class="auth-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>
                </span>
                <input id="auth-email" type="email" name="email" autocomplete="email" placeholder="nome@instituicao.edu" required />
              </div>
            </div>

            <div class="auth-field">
              <label for="auth-password">Palavra-passe</label>
              <div class="auth-input-wrap auth-input-wrap--password">
                <span class="auth-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><rect x="4" y="10.5" width="16" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>
                </span>
                <input id="auth-password" type="password" name="password" autocomplete="current-password" placeholder="Mínimo 10 caracteres" required minlength="10" />
                <button
                  type="button"
                  class="auth-password-toggle"
                  data-password-toggle
                  aria-label="Mostrar palavra-passe"
                  aria-pressed="false"
                >
                  <svg class="icon-eye-open" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 12s3.6-6.5 9.5-6.5S21.5 12 21.5 12s-3.6 6.5-9.5 6.5S2.5 12 2.5 12Z"/>
                    <circle cx="12" cy="12" r="2.8"/>
                  </svg>
                  <svg class="icon-eye-closed" viewBox="0 0 24 24" aria-hidden="true" hidden>
                    <path d="M3 3l18 18"/>
                    <path d="M10.6 5.7A9.6 9.6 0 0 1 12 5.5c5.9 0 9.5 6.5 9.5 6.5a16.8 16.8 0 0 1-3.2 4.1"/>
                    <path d="M6.4 7.7A16.7 16.7 0 0 0 2.5 12s3.6 6.5 9.5 6.5c1.5 0 2.9-.4 4.1-1"/>
                    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>
                  </svg>
                </button>
              </div>
            </div>

            <div class="auth-error" data-auth-error role="alert" aria-live="polite" hidden>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><circle cx="12" cy="16.2" r="0.8" fill="currentColor" stroke="none"/></svg>
              <span data-auth-error-text></span>
            </div>

            <button class="auth-submit" type="submit" data-auth-submit>
              <span class="auth-submit__spinner" aria-hidden="true"></span>
              <span data-auth-submit-label>Entrar</span>
            </button>
          </form>
        </section>
      </section>

      <div class="auth-modal" data-google-modal hidden role="dialog" aria-modal="true" aria-labelledby="auth-google-modal-title">
        <div class="auth-modal__backdrop" data-google-close></div>
        <div class="auth-modal__dialog">
          <header>
            <div>
              <small>Conta Google</small>
              <h2 id="auth-google-modal-title">Escolha uma conta</h2>
            </div>
            <button type="button" data-google-close aria-label="Fechar janela">×</button>
          </header>
          <p>Seleccione uma conta de demonstração ou introduza o seu nome e e-mail Google.</p>
          <div class="auth-google-list">
            ${GOOGLE_ACCOUNTS.map((account, index) => `
              <button type="button" data-google-account="${index}">
                <span class="auth-google-list__avatar">${escapeHtml(account.name[0])}</span>
                <span><strong>${escapeHtml(account.name)}</strong><small>${escapeHtml(account.email)}</small></span>
              </button>`).join('')}
          </div>
          <div class="auth-google-custom">
            <input type="text" data-google-name placeholder="Nome (opcional)" />
            <input type="email" data-google-email placeholder="email@gmail.com" />
            <p class="auth-modal__error" data-google-error hidden></p>
            <button type="button" class="auth-submit" data-google-custom-submit>Continuar</button>
          </div>
        </div>
      </div>
    </div>`;

  const form = rootElement.querySelector('[data-auth-form]');
  const nameField = rootElement.querySelector('[data-name-field]');
  const nameInput = nameField.querySelector('input');
  const emailInput = form.querySelector('input[name="email"]');
  const passwordInput = form.querySelector('input[name="password"]');
  const passwordToggle = rootElement.querySelector('[data-password-toggle]');
  const eyeOpenIcon = passwordToggle.querySelector('.icon-eye-open');
  const eyeClosedIcon = passwordToggle.querySelector('.icon-eye-closed');
  const tabsContainer = rootElement.querySelector('[data-auth-tabs]');
  const showcaseTitle = rootElement.querySelector('[data-showcase-title]');
  const showcaseSubtitle = rootElement.querySelector('[data-showcase-subtitle]');
  const cardTitle = rootElement.querySelector('[data-card-title]');
  const cardSubtitle = rootElement.querySelector('[data-card-subtitle]');
  const submit = rootElement.querySelector('[data-auth-submit]');
  const submitLabel = rootElement.querySelector('[data-auth-submit-label]');
  const errorElement = rootElement.querySelector('[data-auth-error]');
  const errorTextElement = rootElement.querySelector('[data-auth-error-text]');
  const googleModal = rootElement.querySelector('[data-google-modal]');
  const googleError = rootElement.querySelector('[data-google-error]');
  const googleEmailInput = rootElement.querySelector('[data-google-email]');

  function escapeHtml(value) {
    return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  }

  function navigate(path) {
    const router = window.criza?.router;
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  }

  function startSession(response) {
    authStore.setSession({
      accessToken: response.access_token,
      user: {
        id: response.user_id,
        email: response.email,
        name: response.name,
        avatarUrl: response.user?.avatarUrl || '',
      },
    });
    navigate(response.user?.onboarding?.completed ? '/' : '/onboarding');
  }

  function showError(message, focusTarget = null) {
    errorTextElement.textContent = message;
    errorElement.hidden = false;
    if (focusTarget) focusTarget.focus();
  }

  function clearError() {
    errorElement.hidden = true;
    errorTextElement.textContent = '';
  }

  function syncMode() {
    const registration = mode === 'register';
    nameField.hidden = !registration;
    nameInput.required = registration;
    passwordInput.autocomplete = registration ? 'new-password' : 'current-password';
    tabsContainer.classList.toggle('is-register', registration);
    if (showcaseTitle) {
      showcaseTitle.innerHTML = registration
        ? 'Começa o teu <span>percurso clínico.</span>'
        : 'Bem-vindo ao teu <span>espaço clínico.</span>';
    }
    if (showcaseSubtitle) {
      showcaseSubtitle.textContent = registration
        ? 'Personaliza os teus agentes médicos, casos clínicos e laboratório 3D.'
        : 'Acede aos teus agentes médicos, casos clínicos e laboratório 3D.';
    }
    cardTitle.textContent = registration ? 'Criar conta no CRIZA AI' : 'Bem-vindo de volta';
    cardSubtitle.textContent = registration
      ? 'Configure o seu acesso para personalizar o seu estudo.'
      : 'Aceda à sua conta para continuar os seus estudos.';
    submitLabel.textContent = registration ? 'Criar Conta' : 'Entrar';
    rootElement.querySelectorAll('[data-auth-tab]').forEach((button) => {
      const active = button.dataset.authTab === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    clearError();
  }

  function syncPasswordVisibility() {
    passwordInput.type = passwordVisible ? 'text' : 'password';
    passwordToggle.setAttribute('aria-pressed', String(passwordVisible));
    passwordToggle.setAttribute('aria-label', passwordVisible ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe');
    eyeOpenIcon.hidden = passwordVisible;
    eyeClosedIcon.hidden = !passwordVisible;
  }

  passwordToggle.addEventListener('click', () => {
    passwordVisible = !passwordVisible;
    syncPasswordVisibility();
    passwordInput.focus();
  });

  rootElement.querySelectorAll('[data-auth-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      if (mode === button.dataset.authTab) return;
      mode = button.dataset.authTab;
      syncMode();
    });
  });
  syncMode();
  syncPasswordVisibility();

  [nameInput, emailInput, passwordInput].forEach((input) => {
    input.addEventListener('input', () => {
      if (!errorElement.hidden) clearError();
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {
      name: String(nameInput.value || '').trim(),
      email: String(emailInput.value || '').trim(),
      password: String(passwordInput.value || ''),
    };

    if (mode === 'register' && !payload.name) {
      showError('Indique o seu nome completo para criar a conta.', nameInput);
      return;
    }
    if (!payload.email || !emailInput.validity.valid) {
      showError('Introduza um endereço de e-mail válido.', emailInput);
      return;
    }
    if (mode === 'register' && payload.password.length < 10) {
      showError('A palavra-passe deve ter pelo menos 10 caracteres.', passwordInput);
      return;
    }

    submit.disabled = true;
    submit.classList.add('is-loading');
    submitLabel.textContent = mode === 'register' ? 'A criar conta...' : 'A entrar...';
    clearError();

    let succeeded = false;
    try {
      const response = mode === 'register' ? await registerAccount(payload) : await loginAccount(payload);
      if (response?.pending_confirmation) {
        showError(response.message || 'Confirme o seu endereço de e-mail para concluir o registo.');
        return;
      }
      succeeded = true;
      startSession(response);
    } catch (error) {
      showError(error?.message || 'Não foi possível continuar.');
    } finally {
      submit.disabled = false;
      submit.classList.remove('is-loading');
      if (!succeeded) {
        submitLabel.textContent = mode === 'register' ? 'Criar Conta' : 'Entrar';
      }
    }
  });

  function closeGoogleModal() {
    googleModal.hidden = true;
    googleError.hidden = true;
  }

  rootElement.querySelector('[data-google-open]').addEventListener('click', async () => {
    clearError();
    try {
      await loginWithGoogleSimulated();
    } catch (error) {
      showError(error?.message || 'Não foi possível iniciar a autenticação Google.');
    }
  });
  rootElement.querySelectorAll('[data-google-close]').forEach((button) => {
    button.addEventListener('click', closeGoogleModal);
  });

  rootElement.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !googleModal.hidden) closeGoogleModal();
  });

  rootElement.querySelectorAll('[data-google-account]').forEach((button) => {
    button.addEventListener('click', async () => {
      const account = GOOGLE_ACCOUNTS[Number(button.dataset.googleAccount)];
      try {
        await loginWithGoogleSimulated(account);
      } catch (error) {
        googleError.textContent = error?.message || 'Não foi possível iniciar a autenticação Google.';
        googleError.hidden = false;
      }
    });
  });

  rootElement.querySelector('[data-google-custom-submit]').addEventListener('click', async () => {
    const name = rootElement.querySelector('[data-google-name]').value.trim();
    const email = googleEmailInput.value.trim();
    if (!email || !googleEmailInput.validity.valid) {
      googleError.textContent = 'Introduza um endereço de e-mail Google válido.';
      googleError.hidden = false;
      googleEmailInput.focus();
      return;
    }
    googleError.hidden = true;
    try {
      await loginWithGoogleSimulated({ name, email });
    } catch (error) {
      googleError.textContent = error?.message || 'Não foi possível iniciar a autenticação Google.';
      googleError.hidden = false;
    }
  });
}
