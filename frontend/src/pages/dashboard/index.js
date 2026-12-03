import './home.css';
import { getHealth } from '../../services/api/agentService.js';
import { getSessionHistory } from '../../services/multiagentApi.js';
import { getTrainingStats } from '../../services/trainingApi.js';
import { AGENT_OPTIONS, setSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { resolveSessionId } from '../../stores/session/sessionStore.js';
import { queuePrompt, queueTrainingAgent } from '../../stores/session/handoffStore.js';
import { getClinicalSummary } from '../../stores/progress/clinicalProgressStore.js';
import { getDisplayName } from '../../services/api/authService.js';

const TOTAL_AGENTS = AGENT_OPTIONS.length;
const HERO_PROMPTS = [
  { label: 'Fisiologia do coração', prompt: 'Explique a fisiologia do coração e o ciclo cardíaco' },
  { label: 'Anatomia do fígado em 3D', prompt: 'Mostre a anatomia do fígado no Laboratório 3D' },
  { label: 'Sinais de alerta na pneumonia', prompt: 'Quais são os sinais de alerta numa pneumonia?' },
];
const FALLBACK_PROMPTS = [
  'Explique a fisiologia do coração em linguagem simples',
  'Mostre a anatomia do fígado no Laboratório 3D',
  'Quais são os sinais de alerta numa pneumonia?',
];
const SPECIALISTS = [
  { key: 'tutor', name: 'Tutor Médico', specialty: 'Ensino médico' },
  { key: 'anatomy', name: 'Anatomia e Fisiologia', specialty: 'Anatomia e Fisiologia' },
  { key: 'pharmacology', name: 'Farmacologia', specialty: 'Fármacos e interações' },
  { key: 'clinical_reasoning', name: 'Raciocínio Clínico', specialty: 'Diagnóstico diferencial' },
];

const ecgPath = 'M0 30 H28 L34 30 L40 14 L47 46 L54 4 L61 34 L68 30 H96 L104 30 L110 20 L117 38 L124 30 H160 H188 L195 30 L201 14 L208 46 L215 4 L222 34 L229 30 H260 H292 L300 30 L307 20 L314 38 L321 30 H360';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function relativeTime(value) {
  if (!value) return 'agora';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'recente';
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'ontem' : `há ${days} dias`;
}

function navigate(path) {
  const router = window.criza?.router;
  if (router && typeof router.navigate === 'function') router.navigate(path);
  else window.location.href = path;
}

function askMasterAgent(text) {
  const question = String(text || '').trim();
  if (!question) return;
  queuePrompt(question);
  navigate('/assistant');
}

const specialistIcons = {
  tutor: `<svg viewBox="0 0 64 64" aria-hidden="true" class="holo-avatar-svg"><path d="M8 24 32 12l24 12-24 12L8 24Z" fill="none" stroke="#5eead4" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 30v12c8 6 24 6 32 0V30" fill="none" stroke="#14b8a6" stroke-width="2.4" stroke-linecap="round"/><path d="M52 26v15" fill="none" stroke="#5eead4" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  anatomy: `<svg viewBox="0 0 64 64" aria-hidden="true" class="holo-avatar-svg"><path d="M32 54S12 42 12 26a10 10 0 0 1 20-6 10 10 0 0 1 20 6c0 16-20 28-20 28Z" fill="none" stroke="#5eead4" stroke-width="2.4" stroke-linejoin="round"/><path d="M18 30h8l3-6 5 12 4-8 3 2h5" fill="none" stroke="#14b8a6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  pharmacology: `<svg viewBox="0 0 64 64" aria-hidden="true" class="holo-avatar-svg"><rect x="14" y="24" width="36" height="18" rx="9" transform="rotate(-35 32 33)" fill="none" stroke="#5eead4" stroke-width="2.4"/><path d="m26 23 12 20" fill="none" stroke="#14b8a6" stroke-width="2.2" stroke-linecap="round"/><path d="M18 46h8M38 18h8" fill="none" stroke="#14b8a6" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  clinical_reasoning: `<svg viewBox="0 0 64 64" aria-hidden="true" class="holo-avatar-svg"><path d="M26 14a9 9 0 0 0-9 9v3a8 8 0 0 0-2 15 9 9 0 0 0 11 8 8 8 0 0 0 14 0 9 9 0 0 0 11-8 8 8 0 0 0-2-15v-3a9 9 0 0 0-9-9 8 8 0 0 0-14 0Z" fill="none" stroke="#5eead4" stroke-width="2.4" stroke-linejoin="round"/><path d="M32 18v30M24 28h16M22 39h20" fill="none" stroke="#14b8a6" stroke-width="2.2" stroke-linecap="round"/></svg>`,
};

const heroEcg = `<svg class="holo-ecg" viewBox="0 0 360 60" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="ecgGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#14b8a6" stop-opacity="0"/><stop offset="0.25" stop-color="#14b8a6" stop-opacity="0.95"/><stop offset="0.75" stop-color="#5eead4" stop-opacity="0.95"/><stop offset="1" stop-color="#14b8a6" stop-opacity="0"/></linearGradient></defs>
  <path d="${ecgPath}" fill="none" stroke="url(#ecgGrad)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`;

const microphoneSvg = `<svg viewBox="0 0 80 80" aria-hidden="true">
  <defs><linearGradient id="micGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset="1" stop-color="#0d9488"/></linearGradient></defs>
  <rect x="32" y="12" width="16" height="34" rx="8" fill="url(#micGrad)"/>
  <path d="M23 37a17 17 0 0 0 34 0" fill="none" stroke="#2dd4bf" stroke-width="3" stroke-linecap="round"/>
  <path d="M40 54v10M29 66h22" stroke="#2dd4bf" stroke-width="3" stroke-linecap="round"/>
  <g stroke="#14b8a6" stroke-width="2.4" stroke-linecap="round" opacity="0.8"><path d="M14 32v12M20 26v24M60 26v24M66 32v12"/></g>
</svg>`;

const heartSvg = `<svg viewBox="0 0 80 80" aria-hidden="true">
  <defs><linearGradient id="heartGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f87171"/><stop offset="0.55" stop-color="#14b8a6"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs>
  <path d="M40 69S12 53 12 32a15 15 0 0 1 28-8 15 15 0 0 1 28 8c0 21-28 37-28 37z" fill="url(#heartGrad)" stroke="#5eead4" stroke-width="1.5"/>
  <path d="M18 38h12l5-9 7 19 6-13 5 3h9" fill="none" stroke="#e6fffb" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M40 12v-6M24 18l-4-5M56 18l4-5" stroke="#5eead4" stroke-width="2" stroke-linecap="round"/>
</svg>`;

const crossSvg = `<svg viewBox="0 0 80 80" aria-hidden="true">
  <defs><linearGradient id="crossGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6fffb"/><stop offset="0.5" stop-color="#2dd4bf"/><stop offset="1" stop-color="#0d9488"/></linearGradient><filter id="crossGlow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <path d="M32 8h16v24h24v16H48v24H32V48H8V32h24z" fill="url(#crossGrad)" stroke="#5eead4" stroke-width="1.4" filter="url(#crossGlow)"/>
  <path d="M40 16v48M16 40h48" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1"/>
</svg>`;

const clockSvg = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="#14b8a6" stroke-width="2"/><circle cx="24" cy="24" r="15" fill="none" stroke="#2dd4bf" stroke-opacity="0.45"/><path d="M24 12v12l9 5" fill="none" stroke="#5eead4" stroke-width="2.5" stroke-linecap="round"/><circle cx="24" cy="24" r="2.5" fill="#5eead4"/></svg>`;

export default function renderDashboard(rootElement) {
  rootElement.innerHTML = `
    <div class="page dashboard-page criza-dashboard">
      <section class="holo-hero" aria-labelledby="holo-hero-title">
        <div class="holo-hero__backdrop" aria-hidden="true">
          ${heroEcg.replace('class="holo-ecg"', 'class="holo-ecg holo-ecg--ambient"')}
        </div>
        <div class="holo-hero__content">
          <div class="holo-status" data-hero-status>
            <span class="holo-status__dot" aria-hidden="true"></span>
            <span data-hero-status-text>A verificar a plataforma…</span>
          </div>
          <h1 id="holo-hero-title">Olá, <span class="holo-accent" data-hero-name>${escapeHtml(getDisplayName())}</span></h1>
          <p class="holo-hero__subtitle">O seu espaço inteligente para estudar medicina, explorar anatomia 3D e discutir casos clínicos.</p>
          <form class="holo-ask" data-ask-form>
            <button class="holo-ask__voice" type="button" data-voice-shortcut aria-label="Atalho de voz" title="Falar com o Assistente CRIZA">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M8 21h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            </button>
            <input type="text" name="question" autocomplete="off" placeholder="Perguntar ao Assistente CRIZA…" aria-label="Perguntar ao Assistente CRIZA" />
            <button class="holo-ask__submit" type="submit" aria-label="Enviar pergunta">
              <span>Perguntar</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </form>
          <div class="holo-prompts" aria-label="Sugestões rápidas">
            <span class="holo-prompts__label">Experimente:</span>
            ${HERO_PROMPTS.map((item) => `
              <button class="holo-prompt-chip" type="button" data-prompt="${escapeHtml(item.prompt)}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
                <span>${escapeHtml(item.label)}</span>
              </button>`).join('')}
          </div>
        </div>
        <div class="holo-hero__visual" aria-hidden="true">
          <div class="holo-core">
            <div class="holo-core__glow"></div>
            <svg class="holo-core__orbit" viewBox="0 0 280 280">
              <defs>
                <linearGradient id="holoOrbitGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#5eead4" stop-opacity="0.55" />
                  <stop offset="50%" stop-color="#14b8a6" stop-opacity="0.14" />
                  <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0.5" />
                </linearGradient>
              </defs>
              <circle cx="140" cy="140" r="126" fill="none" stroke="url(#holoOrbitGrad)" stroke-width="1" stroke-dasharray="4 8" />
              <circle cx="140" cy="140" r="100" fill="none" stroke="rgba(20, 184, 166, 0.22)" stroke-width="1" />
              <circle cx="140" cy="14" r="3" fill="#5eead4" />
              <circle cx="240" cy="140" r="2.5" fill="#14b8a6" opacity="0.8" />
              <circle cx="140" cy="240" r="2.5" fill="#5eead4" opacity="0.7" />
            </svg>
            <div class="holo-core__emblem">
              <img class="holo-core__logo" src="/criza-logo.png" alt="Logótipo CRIZA AI" />
            </div>
          </div>
          <div class="holo-core__brand">
            <span class="holo-core__wordmark">CRIZA <span>AI</span></span>
            <p class="holo-motto">Estude <span>·</span> Aprenda <span>·</span> Evolua</p>
          </div>
        </div>
      </section>

      <section class="holo-kpis" aria-label="Indicadores do sistema">
        <article class="holo-kpi card">
          <span class="holo-kpi__icon" aria-hidden="true">◆</span>
          <span class="holo-kpi__label">Especialidades Ativas</span>
          <strong class="holo-kpi__value">${TOTAL_AGENTS} <small>/ ${TOTAL_AGENTS}</small></strong>
          <small class="holo-kpi__hint">Especialidades Médicas</small>
        </article>
        <article class="holo-kpi card">
          <span class="holo-kpi__icon" aria-hidden="true">▤</span>
          <span class="holo-kpi__label">Base de Conhecimento</span>
          <strong class="holo-kpi__value" data-kpi-chunks>0</strong>
          <small class="holo-kpi__hint">Tópicos Indexados</small>
        </article>
        <article class="holo-kpi card">
          <span class="holo-kpi__icon" aria-hidden="true">✦</span>
          <span class="holo-kpi__label">Aprendizado Contínuo</span>
          <strong class="holo-kpi__value" data-kpi-examples>0</strong>
          <small class="holo-kpi__hint">Exemplos Validados</small>
        </article>
        <article class="holo-kpi card">
          <span class="holo-kpi__icon" aria-hidden="true">◷</span>
          <span class="holo-kpi__label">Sessão &amp; Progresso</span>
          <strong class="holo-kpi__value" data-kpi-session>0</strong>
          <small class="holo-kpi__hint">Interacções na Sessão</small>
        </article>
      </section>

      <section class="holo-section" aria-labelledby="quick-access-title">
        <div class="holo-section__head">
          <div><p class="holo-eyebrow">Acesso rápido</p><h2 id="quick-access-title">Continue a explorar o CRIZA AI</h2></div>
        </div>
        <div class="holo-access-grid">
          <article class="holo-access card">
            <div class="holo-access__art holo-access__art--voice">${microphoneSvg}</div>
            <h3>Assistente Multimodal</h3>
            <p>Faça perguntas por voz ou texto com o Assistente CRIZA.</p>
            <button class="holo-pill" type="button" data-route="/assistant">Iniciar Agora →</button>
          </article>
          <article class="holo-access card">
            <div class="holo-access__art holo-access__art--lab">${heartSvg}</div>
            <h3>Laboratório 3D</h3>
            <p>Explore a anatomia humana em 360°.</p>
            <button class="holo-pill" type="button" data-route="/laboratory">Explorar →</button>
          </article>
          <article class="holo-access card">
            <div class="holo-access__art holo-access__art--cases">${crossSvg}</div>
            <h3>Casos Clínicos</h3>
            <p>Treine seu raciocínio diagnóstico com pacientes simulados.</p>
            <button class="holo-pill" type="button" data-route="/clinical-cases">Começar →</button>
          </article>
        </div>
      </section>

      <section class="holo-section" aria-labelledby="specialists-title">
        <div class="holo-section__head">
          <div class="holo-section__title">
            <span class="holo-section__icon" aria-hidden="true">✚</span>
            <div><p class="holo-eyebrow">Treinamento e especialização</p><h2 id="specialists-title">Núcleo de Especialistas &amp; Treinamento</h2></div>
          </div>
          <button class="holo-link" type="button" data-route="/agents">Ver todos os ${TOTAL_AGENTS} agentes →</button>
        </div>
        <div class="holo-specialists">
          ${SPECIALISTS.map((specialist) => `
            <article class="holo-specialist card">
              <div class="holo-specialist__avatar">${specialistIcons[specialist.key]}</div>
              <h3>${escapeHtml(specialist.name)}</h3>
              <p class="holo-specialist__specialty">${escapeHtml(specialist.specialty)}</p>
              <p class="holo-specialist__stat"><strong data-specialist-chunks="${specialist.key}">0</strong> tópicos indexados</p>
              <div class="holo-specialist__actions">
                <button class="holo-btn holo-btn--accent" type="button" data-chat-agent="${specialist.key}">▶ Conversar</button>
                <button class="holo-btn holo-btn--dark" type="button" data-train-agent="${specialist.key}">Treinar</button>
              </div>
            </article>`).join('')}
        </div>
      </section>

      <section class="holo-bottom" aria-label="Continuidade e inspiração">
        <article class="holo-continue card">
          <div class="holo-continue__head">
            <span class="holo-clock">${clockSvg}</span>
            <div><p class="holo-eyebrow">Retome o seu estudo</p><h2>Continuar de Onde Paraste</h2></div>
            <span class="holo-case-badge" data-clinical-progress>0 casos clínicos resolvidos</span>
          </div>
          <div class="holo-history" data-history>
            <p class="holo-history__empty">A carregar o histórico da sessão…</p>
          </div>
        </article>
        <article class="holo-quote">
          <div class="holo-quote__mark" aria-hidden="true">“</div>
          <p>O conhecimento é o primeiro passo para salvar vidas.</p>
          <small>— CRIZA AI</small>
          <svg class="holo-quote__ecg" viewBox="0 0 180 50" preserveAspectRatio="none" aria-hidden="true"><path d="M0 32 H26 L33 32 L39 18 L46 42 L53 8 L60 30 L67 32 H96 L104 32 L111 22 L118 38 L125 32 H180" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>
        </article>
      </section>
    </div>`;

  const statusElement = rootElement.querySelector('[data-hero-status]');
  const statusText = rootElement.querySelector('[data-hero-status-text]');
  const sessionId = resolveSessionId();

  const setText = (selector, value) => {
    const element = rootElement.querySelector(selector);
    if (element) element.textContent = String(value);
  };

  const bindPromptButtons = (scope = rootElement) => {
    scope.querySelectorAll('[data-prompt]').forEach((button) => {
      if (button.dataset.bound === 'true') return;
      button.dataset.bound = 'true';
      button.addEventListener('click', () => askMasterAgent(button.dataset.prompt));
    });
  };

  bindPromptButtons();

  rootElement.querySelector('[data-ask-form]').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.question;
    if (!input.value.trim()) {
      input.focus();
      return;
    }
    askMasterAgent(input.value);
  });

  rootElement.querySelector('[data-voice-shortcut]').addEventListener('click', () => navigate('/assistant'));

  rootElement.querySelectorAll('[data-chat-agent]').forEach((button) => {
    button.addEventListener('click', () => {
      setSelectedAgent(button.dataset.chatAgent);
      navigate('/assistant');
    });
  });

  rootElement.querySelectorAll('[data-train-agent]').forEach((button) => {
    button.addEventListener('click', () => {
      queueTrainingAgent(button.dataset.trainAgent);
      navigate('/agents');
    });
  });

  getHealth().then(() => {
    statusText.textContent = `Plataforma Ativa · ${TOTAL_AGENTS} Especialidades Médicas`;
    statusElement.classList.add('is-online');
  }).catch(() => {
    statusText.textContent = 'Plataforma Indisponível · Modo Offline';
    statusElement.classList.add('is-offline');
  });

  const loadTrainingStats = async () => {
    try {
      const stats = await getTrainingStats();
      const entries = Object.values(stats?.by_agent || {});
      const totalChunks = entries.reduce((sum, entry) => sum + toNumber(entry?.chunks), 0);
      const totalExamples = entries.reduce(
        (sum, entry) => sum + toNumber(entry?.validated_feedback ?? entry?.total_feedback),
        0,
      );
      setText('[data-kpi-chunks]', totalChunks);
      setText('[data-kpi-examples]', totalExamples);
      SPECIALISTS.forEach((specialist) => {
        setText(`[data-specialist-chunks="${specialist.key}"]`, toNumber(stats?.by_agent?.[specialist.key]?.chunks));
      });
    } catch (_) {
      setText('[data-kpi-chunks]', '—');
      setText('[data-kpi-examples]', '—');
      SPECIALISTS.forEach((specialist) => {
        setText(`[data-specialist-chunks="${specialist.key}"]`, '—');
      });
    }
  };

  const renderHistory = (messages) => {
    const container = rootElement.querySelector('[data-history]');
    const questions = (Array.isArray(messages) ? messages : [])
      .filter((item) => item?.role === 'user')
      .slice(-3)
      .reverse();
    const items = questions.length
      ? questions.map((item) => `
          <button class="holo-history__item" type="button" data-prompt="${escapeHtml(item.content)}">
            <span class="holo-history__query">${escapeHtml(item.content)}</span>
            <span class="holo-history__time">${escapeHtml(relativeTime(item.created_at))}</span>
            <span class="holo-history__arrow" aria-hidden="true">↗</span>
          </button>`)
      : FALLBACK_PROMPTS.map((prompt) => `
          <button class="holo-history__item" type="button" data-prompt="${escapeHtml(prompt)}">
            <span class="holo-history__query">${escapeHtml(prompt)}</span>
            <span class="holo-history__time">sugestão</span>
            <span class="holo-history__arrow" aria-hidden="true">↗</span>
          </button>`);
    container.innerHTML = items.join('');
    bindPromptButtons(container);
  };

  const loadSession = async () => {
    try {
      const data = await getSessionHistory(sessionId);
      const messages = Array.isArray(data?.messages) ? data.messages : [];
      setText('[data-kpi-session]', messages.length);
      renderHistory(messages);
    } catch (_) {
      setText('[data-kpi-session]', '—');
      renderHistory([]);
    }
  };

  const updateClinicalProgress = () => {
    const badge = rootElement.querySelector('[data-clinical-progress]');
    if (!badge) return;
    const { total, average } = getClinicalSummary();
    badge.textContent = `${total} caso(s) resolvido(s) • ${average}% médio`;
  };

  const syncHeroName = () => {
    const element = rootElement.querySelector('[data-hero-name]');
    if (element) element.textContent = getDisplayName();
  };
  window.addEventListener('criza:user-changed', syncHeroName);
  syncHeroName();

  window.addEventListener('criza:clinical-progress', updateClinicalProgress);
  updateClinicalProgress();
  loadTrainingStats();
  loadSession();
}
