import './landing.css';
import { getCurrentUser } from '../../services/api/authService.js';
import {
  NAV_LINKS,
  HERO_CONTENT,
  MASTER_AGENT,
  SPECIALIST_FILTERS,
  SPECIALISTS,
  LAB_3D_CONTENT,
  CLINICAL_CASES_CONTENT,
  LIBRARY_CONTENT,
  ACADEMY_CONTENT,
  HOW_IT_WORKS_STEPS,
  FAQ_ITEMS,
  LEGAL_CONTENT,
} from './data/landingContent.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const CHECK_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg>`;
const ARROW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`;
const SEARCH_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;

const SPECIALIST_ICONS = {
  heart: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.7 4.5 7.2 4.5c2 0 3.7 1 4.8 2.6 1.1-1.6 2.8-2.6 4.8-2.6 3.5 0 5.6 3.5 4.4 6.8-1.7 4.5-9.2 9.2-9.2 9.2Z"/></svg>`,
  brain: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4.5A3.5 3.5 0 0 0 6 8v.4A3 3 0 0 0 4.5 11a3 3 0 0 0 1.2 2.4A3.2 3.2 0 0 0 9 18.5h1.5V4.5h-1Z"/><path d="M14.5 4.5A3.5 3.5 0 0 1 18 8v.4a3 3 0 0 1 1.5 2.6 3 3 0 0 1-1.2 2.4A3.2 3.2 0 0 1 15 18.5h-1.5V4.5h1Z"/><path d="M8.5 9.5c1 0 1.8.8 1.8 1.8"/><path d="M15.5 9.5c-1 0-1.8.8-1.8 1.8"/><path d="M7.5 14c1.2 0 2-.7 2.5-1.5"/><path d="M16.5 14c-1.2 0-2-.7-2.5-1.5"/></svg>`,
  virus: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 2v5"/><path d="M12 17v5"/><path d="M2 12h5"/><path d="M17 12h5"/><path d="m4.9 4.9 3.5 3.5"/><path d="m15.6 15.6 3.5 3.5"/><path d="m19.1 4.9-3.5 3.5"/><path d="m8.4 15.6-3.5 3.5"/><circle cx="10.5" cy="10.8" r="1"/><circle cx="14" cy="13.2" r="1"/></svg>`,
  pill: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>`,
  stethoscope: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v5a4 4 0 0 0 8 0V3"/><path d="M10 12v3a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="2"/><path d="M5 3h2"/><path d="M13 3h2"/></svg>`,
  microscope: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18h12"/><path d="M4 21h16"/><path d="M9 18v-3a5 5 0 0 1 5-5h1"/><path d="m13 4 4 4-3.5 3.5-4-4Z"/><path d="M15 3l2 2"/></svg>`,
  book: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v16H6.5A2.5 2.5 0 0 0 4 21.5Z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v16h5.5a2.5 2.5 0 0 1 2.5 2.5Z"/></svg>`,
  cube: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 8 4.6v9.8l-8 4.6-8-4.6V7.1Z"/><path d="m12 12 8-4.9"/><path d="m12 12-8-4.9"/><path d="M12 12v9.5"/></svg>`,
  maternal: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.5" r="2.2"/><path d="M12 9.5c-2.6 0-4.5 2-4.5 4.8 0 2.5 1.8 4.6 4.5 6.2 2.7-1.6 4.5-3.7 4.5-6.2 0-2.8-1.9-4.8-4.5-4.8Z"/><path d="M10.2 14.3a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5-9.5-6.5-9.5-6.5Z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  mic: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="10" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2"/><path d="M12 19v3"/><path d="M8 22h8"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 4.5-9 4.5-9-4.5Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/></svg>`,
};

function renderBrandLockup() {
  return `
    <a class="lp-brand" href="#inicio" aria-label="CRIZA AI — Início">
      <img src="/criza-logo.png" alt="Logótipo CRIZA AI" />
      <span class="lp-brand__name">CRIZA <span>AI</span></span>
    </a>`;
}

function renderSpecialistDetail(specialist) {
  return `
    <div class="lp-specialist-detail__meta">${escapeHtml(specialist.domain)}</div>
    <h4>${escapeHtml(specialist.name)}</h4>
    <p>${escapeHtml(specialist.summary)}</p>
    <div class="lp-specialist-detail__prompt">«${escapeHtml(specialist.samplePrompt)}»</div>`;
}

function renderSpecialistStories(filterId, activeSpecialistId) {
  const list = filterId === 'all'
    ? SPECIALISTS
    : SPECIALISTS.filter((item) => item.category === filterId);

  return list.map((agent) => {
    const isActive = agent.id === activeSpecialistId;
    const iconSvg = SPECIALIST_ICONS[agent.icon] || SPECIALIST_ICONS.heart;
    return `
      <button
        type="button"
        role="tab"
        class="lp-story-item ${isActive ? 'is-active' : ''}"
        aria-selected="${isActive ? 'true' : 'false'}"
        data-specialist-id="${escapeHtml(agent.id)}"
        title="${escapeHtml(agent.name)}"
      >
        <span class="lp-story-ring" aria-hidden="true">
          <span class="lp-story-circle">
            ${iconSvg}
          </span>
        </span>
        <span class="lp-story-label">${escapeHtml(agent.shortName || agent.name)}</span>
      </button>`;
  }).join('');
}

function renderClinicalSlide(caseItem, idx) {
  return `
    <div class="lp-clinical-slide" role="group" aria-roledescription="slide" aria-label="Slide ${idx + 1} de 3: ${escapeHtml(caseItem.specialty)}">
      <div class="lp-clinical__summary-meta">Caso 0${idx + 1} · ${escapeHtml(caseItem.specialty)} · ${escapeHtml(caseItem.difficulty)}</div>
      <h3 class="lp-clinical-slide__title">${escapeHtml(caseItem.title)}</h3>
      <p class="lp-clinical-slide__patient">${escapeHtml(caseItem.patient)} — ${escapeHtml(caseItem.focus)}</p>
    </div>`;
}

export default function renderLanding(rootElement) {
  const user = getCurrentUser();
  const isAuthenticated = Boolean(user);
  const dashboardRoute = user?.onboarding?.completed ? '/dashboard' : '/onboarding';
  let activeFilter = 'all';
  let activeSpecialistId = SPECIALISTS[0].id;
  const initialSpecialist = SPECIALISTS[0];
  const initialCase = CLINICAL_CASES_CONTENT.previewCases[0];

  rootElement.innerHTML = `
    <div class="criza-landing">
      <header class="lp-nav">
        <div class="lp-nav__inner">
          ${renderBrandLockup()}

          <nav class="lp-nav__links" aria-label="Navegação principal">
            ${NAV_LINKS.map((item) => `<a href="${item.href}" data-scroll-link>${escapeHtml(item.label)}</a>`).join('')}
          </nav>

          <div class="lp-nav__actions">
            ${isAuthenticated
              ? `<a class="lp-btn lp-btn--primary" href="${dashboardRoute}" data-route="${dashboardRoute}">Dashboard ${ARROW_ICON}</a>`
              : `
                <a class="lp-btn lp-btn--ghost" href="/login" data-route="/login">Entrar</a>
                <a class="lp-btn lp-btn--primary" href="/register" data-route="/register">Criar conta</a>
              `}
          </div>

          <button
            type="button"
            class="lp-nav__burger"
            data-mobile-toggle
            aria-expanded="false"
            aria-controls="lp-mobile-menu"
            aria-label="Abrir menu de navegação"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16"/>
              <path d="M4 12h16"/>
              <path d="M4 17h16"/>
            </svg>
          </button>
        </div>
      </header>

      <div id="lp-mobile-menu" class="lp-mobile-menu" data-mobile-menu hidden>
        <nav class="lp-mobile-menu__links" aria-label="Navegação móvel">
          ${NAV_LINKS.map((item) => `<a href="${item.href}" data-scroll-link>${escapeHtml(item.label)}</a>`).join('')}
        </nav>
        <div class="lp-mobile-menu__actions">
          ${isAuthenticated
            ? `<a class="lp-btn lp-btn--primary" href="${dashboardRoute}" data-route="${dashboardRoute}">Dashboard</a>`
            : `
              <a class="lp-btn lp-btn--secondary" href="/login" data-route="/login">Entrar</a>
              <a class="lp-btn lp-btn--primary" href="/register" data-route="/register">Criar conta</a>
            `}
        </div>
      </div>

      <main>
        <!-- 1. HERO SECTION (Mesmo gradiente esmeralda-petróleo de Casos Clínicos) -->
        <section id="inicio" class="lp-hero lp-section--emerald-gradient">
          <div class="lp-hero__grid-bg" aria-hidden="true"></div>

          <div class="lp-container lp-hero__layout">
            <div class="lp-hero__copy">
              <p class="lp-hero__kicker">${escapeHtml(HERO_CONTENT.kicker)}</p>
              <h1 class="lp-hero__title">
                Aprender medicina, <span>com inteligência aplicada</span>
              </h1>
              <p class="lp-hero__desc">${escapeHtml(HERO_CONTENT.description)}</p>

              <div class="lp-hero__ctas">
                ${isAuthenticated
                  ? `<a class="lp-btn lp-btn--primary lp-btn--lg" href="${dashboardRoute}" data-route="${dashboardRoute}">Aceder ao Dashboard ${ARROW_ICON}</a>`
                  : `<a class="lp-btn lp-btn--primary lp-btn--lg" href="/register" data-route="/register">${escapeHtml(HERO_CONTENT.primaryCta)} ${ARROW_ICON}</a>`}
                <a class="lp-btn lp-btn--secondary lp-btn--lg" href="#ia-especializada" data-scroll-link>${escapeHtml(HERO_CONTENT.secondaryCta)}</a>
              </div>

              <div class="lp-hero__meta" aria-label="Pilares da plataforma">
                ${HERO_CONTENT.highlights.map((item, idx) => `
                  <span class="lp-hero__meta-item">${escapeHtml(item)}</span>
                  ${idx < HERO_CONTENT.highlights.length - 1 ? '<span class="lp-hero__meta-sep" aria-hidden="true">·</span>' : ''}
                `).join('')}
              </div>
            </div>

            <div class="lp-hero__visual" aria-label="Núcleo tecnológico inteligente CRIZA AI">
              <div class="lp-core-stage">
                <div class="lp-core-stage__halo" aria-hidden="true"></div>
                <div class="lp-core-stage__ring lp-core-stage__ring--outer" aria-hidden="true"></div>
                <div class="lp-core-stage__ring lp-core-stage__ring--inner" aria-hidden="true"></div>
                <div class="lp-core-stage__frame">
                  <img
                    src="/assets/landing/criza-hero-core.jpg"
                    alt="Esfera tecnológica inteligente CRIZA AI com conectividade neural e geometria anatómica"
                    loading="eager"
                    referrerpolicy="no-referrer"
                    onerror="this.style.display='none'"
                  />
                </div>
                <div class="lp-core-stage__caption">
                  <span class="lp-core-stage__caption-dot" aria-hidden="true"></span>
                  Núcleo Multiagente · Medicina &amp; IA
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 2. ESPECIALIDADES IA (Bento Grid resumido e profissional) -->
        <section id="ia-especializada" class="lp-section lp-section--tinted" data-reveal>
          <div class="lp-container">
            <div class="lp-section-head lp-section-head--split">
              <div>
                <span class="lp-eyebrow">Especialidades IA</span>
                <h2 class="lp-section-title">Um coordenador. Doze especialistas.</h2>
              </div>

              <div class="lp-filter-tabs" role="tablist" aria-label="Filtrar especialidades por área">
                ${SPECIALIST_FILTERS.map((filter, idx) => `
                  <button
                    type="button"
                    role="tab"
                    class="lp-filter-tab ${idx === 0 ? 'is-active' : ''}"
                    aria-selected="${idx === 0 ? 'true' : 'false'}"
                    data-specialist-filter="${escapeHtml(filter.id)}"
                  >
                    ${escapeHtml(filter.label)}
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="lp-bento-master">
              <div class="lp-bento-master__info">
                <span class="lp-bento-master__role">${escapeHtml(MASTER_AGENT.role)}</span>
                <h3>${escapeHtml(MASTER_AGENT.name)}</h3>
                <p>Coordena os especialistas em paralelo, cruza a tua biblioteca RAG e entrega uma síntese clínica estruturada.</p>
              </div>

              <div class="lp-specialist-detail" data-specialist-detail aria-live="polite">
                ${renderSpecialistDetail(initialSpecialist)}
              </div>
            </div>

            <div class="lp-stories-track" role="tablist" aria-label="Especialistas médicos CRIZA AI" data-specialist-grid>
              ${renderSpecialistStories(activeFilter, activeSpecialistId)}
            </div>
          </div>
        </section>

        <!-- 3. LABORATÓRIO ANATÓMICO 3D (Holograma puro sem card, ampliado) -->
        <section id="laboratorio-3d" class="lp-section lp-lab" data-reveal>
          <div class="lp-container lp-lab__layout">
            <div class="lp-lab__holo-stage">
              <div class="lp-lab__holo-glow" aria-hidden="true"></div>
              <img
                src="/assets/landing/holographic_muscular_anatomy_1796152996760.jpg"
                alt="Visualização holográfica 3D do sistema muscular humano em postura anatómica frontal com iluminação esmeralda e ciano"
                loading="lazy"
                referrerpolicy="no-referrer"
                onerror="this.style.display='none'"
              />
            </div>

            <div class="lp-lab__copy">
              <span class="lp-eyebrow">${escapeHtml(LAB_3D_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(LAB_3D_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(LAB_3D_CONTENT.description)}</p>

              <div class="lp-lab__specs">
                ${LAB_3D_CONTENT.specs.map((spec, idx) => `
                  <div class="lp-lab__spec">
                    <span class="lp-lab__spec-num">0${idx + 1}</span>
                    <div>
                      <h3>${escapeHtml(spec.label)}</h3>
                      <p>${escapeHtml(spec.detail)}</p>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </section>

        <!-- 4. BIBLIOTECA RAG -->
        <section id="biblioteca" class="lp-section" data-reveal>
          <div class="lp-container lp-split-feature">
            <div>
              <span class="lp-eyebrow">${escapeHtml(LIBRARY_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(LIBRARY_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(LIBRARY_CONTENT.description)}</p>

              <ul class="lp-clean-list">
                ${LIBRARY_CONTENT.highlights.map((item) => `
                  <li>${CHECK_ICON}<span>${escapeHtml(item)}</span></li>
                `).join('')}
              </ul>
            </div>

            <div class="lp-ui-mockup" aria-label="Pré-visualização da Biblioteca RAG">
              <div class="lp-ui-mockup__top">
                <span class="lp-ui-mockup__title">Biblioteca Documental · RAG</span>
                <span class="lp-ui-mockup__meta">3 fontes activas</span>
              </div>
              <div class="lp-ui-mockup__search">
                ${SEARCH_ICON}
                <span>${escapeHtml(LIBRARY_CONTENT.mockupQuery)}</span>
              </div>
              <div class="lp-ui-mockup__rows">
                ${LIBRARY_CONTENT.mockupDocs.map((doc) => `
                  <div class="lp-ui-mockup__row">
                    <div>
                      <strong>${escapeHtml(doc.title)}</strong>
                      <small>${escapeHtml(doc.scope)}</small>
                    </div>
                    <span class="lp-ui-mockup__score">${escapeHtml(doc.match)}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </section>

        <!-- 5. ACADEMIA MÉDICA -->
        <section id="academia" class="lp-section lp-section--tinted" data-reveal>
          <div class="lp-container lp-split-feature lp-split-feature--reverse">
            <div class="lp-ui-mockup" aria-label="Pré-visualização da Academia Médica">
              <div class="lp-ui-mockup__top">
                <span class="lp-ui-mockup__title">Trilhas de Estudo</span>
                <span class="lp-ui-mockup__meta">Progresso semanal</span>
              </div>
              <div class="lp-academy-tracks">
                ${ACADEMY_CONTENT.tracks.map((track) => `
                  <div class="lp-academy-track">
                    <div class="lp-academy-track__head">
                      <strong>${escapeHtml(track.name)}</strong>
                      <span>${track.progress}%</span>
                    </div>
                    <div class="lp-academy-track__bar">
                      <span style="width: ${track.progress}%"></span>
                    </div>
                    <small>${escapeHtml(track.level)} · ${escapeHtml(track.modules)}</small>
                  </div>
                `).join('')}
              </div>
            </div>

            <div>
              <span class="lp-eyebrow">${escapeHtml(ACADEMY_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(ACADEMY_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(ACADEMY_CONTENT.description)}</p>

              <ul class="lp-clean-list">
                ${ACADEMY_CONTENT.pillars.map((item) => `
                  <li>${CHECK_ICON}<span>${escapeHtml(item)}</span></li>
                `).join('')}
              </ul>
            </div>
          </div>
        </section>

        <!-- 6. CASOS CLÍNICOS INTERACTIVOS (Compacto, sem cards, imagem de fundo lateral ao texto) -->
        <section id="casos-clinicos" class="lp-section lp-section--emerald-gradient lp-clinical" data-reveal>
          <div class="lp-clinical__bg" aria-hidden="true">
            ${CLINICAL_CASES_CONTENT.previewCases.map((item, idx) => `
              <img
                src="${escapeHtml(item.image || '/assets/landing/criza-lab-3d.jpg')}"
                alt=""
                class="lp-clinical__bg-img ${idx === 0 ? 'is-active' : ''}"
                data-case-bg="${idx}"
                loading="lazy"
                referrerpolicy="no-referrer"
                onerror="this.style.display='none'"
              />
            `).join('')}
          </div>

          <div class="lp-container lp-clinical__inner">
            <div class="lp-clinical__content" data-clinical-carousel aria-roledescription="carousel" aria-label="Casos clínicos interactivos">
              <span class="lp-eyebrow">${escapeHtml(CLINICAL_CASES_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(CLINICAL_CASES_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(CLINICAL_CASES_CONTENT.description)}</p>

              <div class="lp-clinical-viewport">
                <div class="lp-clinical-track" data-case-track>
                  ${CLINICAL_CASES_CONTENT.previewCases.map((item, idx) => renderClinicalSlide(item, idx)).join('')}
                </div>
              </div>

              <div class="lp-clinical__controls-row">
                <div class="lp-clinical__dots" aria-label="Indicadores de slide">
                  ${CLINICAL_CASES_CONTENT.previewCases.map((item, idx) => `
                    <button
                      type="button"
                      class="lp-clinical__dot ${idx === 0 ? 'is-active' : ''}"
                      aria-label="Ir para ${escapeHtml(item.specialty)}"
                      aria-current="${idx === 0 ? 'true' : 'false'}"
                      data-case-dot="${idx}"
                    ></button>
                  `).join('')}
                </div>

                <div class="lp-clinical__arrows">
                  <span class="lp-clinical__counter" data-case-counter>01 / 0${CLINICAL_CASES_CONTENT.previewCases.length}</span>
                  <button type="button" class="lp-clinical__arrow" data-case-prev aria-label="Slide anterior">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18 9 12l6-6"/></svg>
                  </button>
                  <button type="button" class="lp-clinical__arrow" data-case-next aria-label="Próximo slide">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                  </button>
                </div>
              </div>

              <p class="lp-clinical__disclaimer" role="note">
                ${escapeHtml(CLINICAL_CASES_CONTENT.disclaimer)}
              </p>
            </div>
          </div>
        </section>

        <!-- 7. COMO FUNCIONA -->
        <section id="como-funciona" class="lp-section" data-reveal>
          <div class="lp-container">
            <div class="lp-section-head">
              <span class="lp-eyebrow">Como Funciona</span>
              <h2 class="lp-section-title">Do primeiro acesso à rotina clínica.</h2>
            </div>

            <div class="lp-steps">
              ${HOW_IT_WORKS_STEPS.map((item) => `
                <article class="lp-step">
                  <span class="lp-step__num">${escapeHtml(item.step)}</span>
                  <h3>${escapeHtml(item.title)}</h3>
                  <p>${escapeHtml(item.body)}</p>
                </article>
              `).join('')}
            </div>
          </div>
        </section>

        <!-- 8. PERGUNTAS FREQUENTES (Centrado e Executivo) -->
        <section id="faq" class="lp-section lp-section--tinted" data-reveal>
          <div class="lp-container">
            <div class="lp-faq__header">
              <span class="lp-eyebrow">Perguntas Frequentes</span>
              <h2 class="lp-section-title">Respostas directas sobre a plataforma.</h2>
              <p class="lp-section-desc">
                Tudo o que precisa de saber sobre os especialistas, o Laboratório 3D e a personalização.
              </p>
            </div>

            <div class="lp-faq__list">
              ${FAQ_ITEMS.map((item, idx) => `
                <article class="lp-faq__item ${idx === 0 ? 'is-open' : ''}" data-faq-item>
                  <button
                    type="button"
                    class="lp-faq__trigger"
                    aria-expanded="${idx === 0 ? 'true' : 'false'}"
                    aria-controls="faq-panel-${idx}"
                    data-faq-trigger
                  >
                    <span>${escapeHtml(item.question)}</span>
                    <span class="lp-faq__icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                    </span>
                  </button>
                  <div id="faq-panel-${idx}" class="lp-faq__panel" data-faq-panel ${idx === 0 ? '' : 'hidden'}>
                    ${escapeHtml(item.answer)}
                  </div>
                </article>
              `).join('')}
            </div>
          </div>
        </section>

        <!-- 9. BANNER FINAL DE CONVERSÃO -->
        <section class="lp-cta-final" data-reveal>
          <div class="lp-container">
            <div class="lp-cta-box">
              <div class="lp-cta-box__copy">
                <h2>O futuro da aprendizagem médica começa aqui.</h2>
                <p>
                  Cria a tua conta e acede ao Assistente multiagente, Laboratório 3D e Casos Clínicos da CRIZA AI.
                </p>
              </div>
              <div class="lp-cta-box__actions">
                ${isAuthenticated
                  ? `<a class="lp-btn lp-btn--light lp-btn--lg" href="${dashboardRoute}" data-route="${dashboardRoute}">Ir para o Dashboard ${ARROW_ICON}</a>`
                  : `<a class="lp-btn lp-btn--light lp-btn--lg" href="/register" data-route="/register">Começar gratuitamente ${ARROW_ICON}</a>`}
              </div>
            </div>
          </div>
        </section>
      </main>

      <!-- 10. FOOTER MINIMALISTA -->
      <footer class="lp-footer">
        <div class="lp-container">
          <div class="lp-footer__top">
            <div>
              ${renderBrandLockup()}
              <p class="lp-footer__about">
                Plataforma inteligente de formação médica com IA multiagente, anatomia 3D e casos clínicos.
              </p>
            </div>

            <div class="lp-footer__links-row">
              <a href="#ia-especializada" data-scroll-link>Especialidades</a>
              <a href="#laboratorio-3d" data-scroll-link>Laboratório 3D</a>
              <a href="#casos-clinicos" data-scroll-link>Casos Clínicos</a>
              <a href="#biblioteca" data-scroll-link>Biblioteca RAG</a>
              ${isAuthenticated
                ? `<a href="${dashboardRoute}" data-route="${dashboardRoute}">Dashboard</a>`
                : `<a href="/login" data-route="/login">Entrar</a><a href="/register" data-route="/register">Criar conta</a>`}
              <button type="button" data-legal-open="privacy">Privacidade</button>
              <button type="button" data-legal-open="terms">Termos</button>
            </div>
          </div>

          <div class="lp-footer__bottom">
            <span>© 2026 CRIZA AI. Todos os direitos reservados.</span>
            <span>Conteúdo educativo para formação médica — não substitui avaliação clínica.</span>
          </div>
        </div>
      </footer>

      <div class="lp-modal" data-legal-modal hidden role="dialog" aria-modal="true" aria-labelledby="lp-legal-title">
        <div class="lp-modal__backdrop" data-legal-close></div>
        <div class="lp-modal__dialog">
          <div class="lp-modal__header">
            <h2 id="lp-legal-title" data-legal-title></h2>
            <button type="button" class="lp-modal__close" data-legal-close aria-label="Fechar janela">×</button>
          </div>
          <div class="lp-modal__body" data-legal-body></div>
        </div>
      </div>
    </div>`;

  const mobileToggle = rootElement.querySelector('[data-mobile-toggle]');
  const mobileMenu = rootElement.querySelector('[data-mobile-menu]');

  function closeMobileMenu() {
    if (!mobileMenu || !mobileToggle) return;
    mobileMenu.hidden = true;
    mobileToggle.setAttribute('aria-expanded', 'false');
    mobileToggle.setAttribute('aria-label', 'Abrir menu de navegação');
  }

  mobileToggle?.addEventListener('click', () => {
    const willOpen = mobileMenu.hidden;
    mobileMenu.hidden = !willOpen;
    mobileToggle.setAttribute('aria-expanded', String(willOpen));
    mobileToggle.setAttribute('aria-label', willOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
  });

  rootElement.querySelectorAll('[data-scroll-link]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const targetId = link.getAttribute('href');
      if (!targetId || !targetId.startsWith('#')) return;
      const targetEl = rootElement.querySelector(targetId);
      if (!targetEl) return;
      event.preventDefault();
      closeMobileMenu();
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      targetEl.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    });
  });

  const specialistDetailEl = rootElement.querySelector('[data-specialist-detail]');
  const specialistGridEl = rootElement.querySelector('[data-specialist-grid]');
  const filterTabs = rootElement.querySelectorAll('[data-specialist-filter]');

  function bindSpecialistButtons() {
    const buttons = rootElement.querySelectorAll('[data-specialist-id]');
    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        const found = SPECIALISTS.find((item) => item.id === button.dataset.specialistId);
        if (!found || !specialistDetailEl) return;
        activeSpecialistId = found.id;
        buttons.forEach((btn) => {
          const active = btn === button;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-selected', String(active));
        });
        specialistDetailEl.innerHTML = renderSpecialistDetail(found);
      });
    });
  }

  filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const nextFilter = tab.dataset.specialistFilter || 'all';
      if (nextFilter === activeFilter) return;
      activeFilter = nextFilter;

      filterTabs.forEach((btn) => {
        const active = btn === tab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });

      const visibleList = activeFilter === 'all'
        ? SPECIALISTS
        : SPECIALISTS.filter((item) => item.category === activeFilter);

      if (!visibleList.some((item) => item.id === activeSpecialistId) && visibleList[0]) {
        activeSpecialistId = visibleList[0].id;
        if (specialistDetailEl) {
          specialistDetailEl.innerHTML = renderSpecialistDetail(visibleList[0]);
        }
      }

      if (specialistGridEl) {
        specialistGridEl.innerHTML = renderSpecialistStories(activeFilter, activeSpecialistId);
        bindSpecialistButtons();
      }
    });
  });

  bindSpecialistButtons();

  const caseCarouselEl = rootElement.querySelector('[data-clinical-carousel]');
  const caseTrackEl = rootElement.querySelector('[data-case-track]');
  const caseCounterEl = rootElement.querySelector('[data-case-counter]');
  const caseBgImages = rootElement.querySelectorAll('[data-case-bg]');
  const caseDots = rootElement.querySelectorAll('[data-case-dot]');
  const casePrevBtn = rootElement.querySelector('[data-case-prev]');
  const caseNextBtn = rootElement.querySelector('[data-case-next]');
  const totalCases = CLINICAL_CASES_CONTENT.previewCases.length;
  let activeCaseIndex = 0;

  function goToCaseSlide(nextIndex) {
    if (!caseTrackEl || !totalCases) return;
    activeCaseIndex = ((nextIndex % totalCases) + totalCases) % totalCases;
    caseTrackEl.style.transform = `translateX(-${activeCaseIndex * 100}%)`;
    if (caseCounterEl) {
      caseCounterEl.textContent = `0${activeCaseIndex + 1} / 0${totalCases}`;
    }
    caseBgImages.forEach((img, idx) => {
      img.classList.toggle('is-active', idx === activeCaseIndex);
    });
    caseDots.forEach((dot, idx) => {
      const active = idx === activeCaseIndex;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-current', active ? 'true' : 'false');
    });
  }

  caseDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      goToCaseSlide(Number(dot.dataset.caseDot));
    });
  });

  casePrevBtn?.addEventListener('click', () => goToCaseSlide(activeCaseIndex - 1));
  caseNextBtn?.addEventListener('click', () => goToCaseSlide(activeCaseIndex + 1));

  const faqItems = rootElement.querySelectorAll('[data-faq-item]');
  faqItems.forEach((item) => {
    const trigger = item.querySelector('[data-faq-trigger]');
    const panel = item.querySelector('[data-faq-panel]');
    trigger?.addEventListener('click', () => {
      const isOpen = item.classList.contains('is-open');
      faqItems.forEach((other) => {
        const otherTrigger = other.querySelector('[data-faq-trigger]');
        const otherPanel = other.querySelector('[data-faq-panel]');
        other.classList.remove('is-open');
        otherTrigger?.setAttribute('aria-expanded', 'false');
        if (otherPanel) otherPanel.hidden = true;
      });
      if (!isOpen) {
        item.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        if (panel) panel.hidden = false;
      }
    });
  });

  const legalModal = rootElement.querySelector('[data-legal-modal]');
  const legalTitle = rootElement.querySelector('[data-legal-title]');
  const legalBody = rootElement.querySelector('[data-legal-body]');

  function closeLegalModal() {
    if (legalModal) legalModal.hidden = true;
  }

  rootElement.querySelectorAll('[data-legal-open]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.legalOpen;
      const content = LEGAL_CONTENT[key];
      if (!content || !legalModal || !legalTitle || !legalBody) return;
      legalTitle.textContent = content.title;
      legalBody.innerHTML = content.sections.map((sec) => `
        <section>
          <h3>${escapeHtml(sec.heading)}</h3>
          <p>${escapeHtml(sec.text)}</p>
        </section>
      `).join('');
      legalModal.hidden = false;
    });
  });

  rootElement.querySelectorAll('[data-legal-close]').forEach((el) => {
    el.addEventListener('click', closeLegalModal);
  });

  rootElement._landingAbort?.abort();
  const abortController = new AbortController();
  rootElement._landingAbort = abortController;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let isCaseHovered = false;
  if (caseCarouselEl && !prefersReduced) {
    const clinicalSectionEl = rootElement.querySelector('#casos-clinicos');
    clinicalSectionEl?.addEventListener('mouseenter', () => { isCaseHovered = true; }, { signal: abortController.signal });
    clinicalSectionEl?.addEventListener('mouseleave', () => { isCaseHovered = false; }, { signal: abortController.signal });
    const slideInterval = window.setInterval(() => {
      if (!rootElement.isConnected) {
        window.clearInterval(slideInterval);
        return;
      }
      if (!isCaseHovered) {
        goToCaseSlide(activeCaseIndex + 1);
      }
    }, 6500);
    abortController.signal.addEventListener('abort', () => window.clearInterval(slideInterval), { once: true });
  }

  const onKeyDown = (event) => {
    if (!rootElement.isConnected) {
      abortController.abort();
      return;
    }
    if (event.key === 'Escape') {
      closeMobileMenu();
      closeLegalModal();
    }
  };
  document.addEventListener('keydown', onKeyDown, { signal: abortController.signal });

  const revealTargets = rootElement.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    revealTargets.forEach((el) => observer.observe(el));
  } else {
    revealTargets.forEach((el) => el.classList.add('is-visible'));
  }
}
