import './clinical.css';
import {
  askClinicalTutor,
  fetchClinicalCases,
  fetchClinicalPerformance,
  fetchClinicalSession,
  fetchUserClinicalSessions,
  finalizeClinicalSession,
  getSavedActiveSessionId,
  investigateClinicalSession,
  orderClinicalExam,
  setSavedActiveSessionId,
  startClinicalSession,
  toggleClinicalBookmark,
  updateClinicalStage,
} from '../../services/clinicalCasesApi.js';
import { saveSolvedCase, syncSolvedCasesFromPerformance } from '../../stores/progress/clinicalProgressStore.js';
import { queuePrompt } from '../../stores/session/handoffStore.js';
import { setSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { formatTimerSeconds, renderSimulationWorkspace } from './simulationView.js';

const SPECIALTIES = [
  'Todas',
  'Cardiologia',
  'Neurologia',
  'Pediatria',
  'Medicina Interna',
  'Cirurgia Geral',
  'Ginecologia e Obstetrícia',
  'Pneumologia',
  'Endocrinologia',
  'Nefrologia',
  'Infectologia',
  'Dermatologia',
  'Psiquiatria',
];

const DIFFICULTIES = ['Todos', 'Iniciante', 'Intermédio', 'Avançado'];
const STATUS_LABELS = {
  not_started: 'Não iniciado',
  in_progress: 'Em andamento',
  completed: 'Concluído',
};

const PILLAR_LABELS = {
  anamnesis: 'Anamnese (15%)',
  physicalExam: 'Exame Físico (15%)',
  examSelection: 'Seleção de Exames (15%)',
  clinicalReasoning: 'Raciocínio Clínico (25%)',
  diagnosis: 'Diagnóstico (20%)',
  treatmentPlan: 'Plano Terapêutico (10%)',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch (_) {
    return String(value);
  }
}

export default function renderClinicalCases(rootElement) {
  const state = {
    loading: true,
    error: '',
    activeTab: 'explore', // explore | simulations | bookmarks | performance
    filters: {
      search: '',
      specialty: 'Todas',
      difficulty: 'Todos',
      status: 'Todos',
      duration: 'Todas',
    },
    summary: { totalCases: 12, completedCount: 0, inProgressCount: 0, bookmarksCount: 0, averageScore: 0, progressPercent: 0 },
    cases: [],
    sessions: [],
    performance: null,
    launchModalCase: null,
    launchMode: 'simulation',
    launchChallengeMinutes: 20,
    activeSessionState: null,
    tutorPending: false,
    busyAction: false,
    actionError: '',
  };

  let timerInterval = null;
  let timerSyncCounter = 0;

  if (rootElement._clinicalAbort) rootElement._clinicalAbort.abort();
  const events = new AbortController();
  rootElement._clinicalAbort = events;

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function syncChallengeTimerLoop() {
    stopTimer();
    const sess = state.activeSessionState?.session;
    if (!sess || sess.mode !== 'challenge' || sess.status !== 'in_progress' || sess.timerPaused) return;

    timerInterval = setInterval(() => {
      if (!rootElement.isConnected || events.signal.aborted) {
        stopTimer();
        return;
      }
      const cur = state.activeSessionState?.session;
      if (!cur || cur.mode !== 'challenge' || cur.status !== 'in_progress' || cur.timerPaused) {
        stopTimer();
        return;
      }
      if (cur.timerRemainingSeconds > 0) {
        cur.timerRemainingSeconds -= 1;
        const display = rootElement.querySelector('[data-timer-display]');
        if (display) {
          display.textContent = formatTimerSeconds(cur.timerRemainingSeconds);
          display.closest('.sim-timer')?.classList.toggle('is-urgent', cur.timerRemainingSeconds <= 180);
        }
        timerSyncCounter += 1;
        if (timerSyncCounter % 15 === 0) {
          updateClinicalStage(cur.id, { timerRemainingSeconds: cur.timerRemainingSeconds }).catch(() => {});
        }
      } else {
        stopTimer();
      }
    }, 1000);
  }

  function renderCaseCard(item) {
    const statusLabel = STATUS_LABELS[item.status] || 'Não iniciado';
    const diffClass = item.difficulty === 'Iniciante'
      ? 'is-beginner'
      : item.difficulty === 'Intermédio'
        ? 'is-intermediate'
        : 'is-advanced';

    const primaryLabel = item.status === 'in_progress'
      ? `Retomar (Etapa ${item.activeStage || 1})`
      : item.status === 'completed'
        ? 'Nova Simulação'
        : 'Iniciar Caso';

    return `
      <article class="cc-card" data-case-card="${escapeHtml(item.id)}">
        <div class="cc-card__top">
          <div class="cc-card__meta">
            <span>${escapeHtml(item.code)}</span>
            <span aria-hidden="true">·</span>
            <span>${escapeHtml(item.specialty)}</span>
            <span aria-hidden="true">·</span>
            <span class="cc-diff ${diffClass}">${escapeHtml(item.difficulty)}</span>
            <span aria-hidden="true">·</span>
            <span>${item.estimatedMinutes} min</span>
          </div>
          <button
            type="button"
            class="cc-bookmark-btn ${item.bookmarked ? 'is-saved' : ''}"
            data-toggle-bookmark="${escapeHtml(item.id)}"
            aria-label="${item.bookmarked ? 'Remover dos casos guardados' : 'Guardar caso'}"
            title="${item.bookmarked ? 'Remover dos guardados' : 'Guardar caso'}"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1Z"/></svg>
          </button>
        </div>

        <h3 class="cc-card__title">${escapeHtml(item.title)}</h3>
        <p class="cc-card__summary">${escapeHtml(item.summary)}</p>

        <footer class="cc-card__foot">
          <div class="cc-card__status">
            <span class="cc-status-text is-${escapeHtml(item.status)}">${escapeHtml(statusLabel)}</span>
            ${item.bestScore !== null ? `<span aria-hidden="true">·</span><strong class="cc-score-inline">Melhor: ${item.bestScore}%</strong>` : ''}
          </div>
          <div class="cc-card__actions">
            ${item.lastCompletedSessionId ? `<button type="button" class="cc-btn cc-btn--ghost" data-open-session="${escapeHtml(item.lastCompletedSessionId)}">Rever Relatório</button>` : ''}
            ${item.activeSessionId
              ? `<button type="button" class="cc-btn cc-btn--primary" data-open-session="${escapeHtml(item.activeSessionId)}">${escapeHtml(primaryLabel)}</button>`
              : `<button type="button" class="cc-btn cc-btn--primary" data-launch-case="${escapeHtml(item.id)}">${escapeHtml(primaryLabel)}</button>`}
          </div>
        </footer>
      </article>
    `;
  }

  function getFilteredCases(bookmarkedOnly = false) {
    const search = state.filters.search.trim().toLowerCase();
    return state.cases.filter((item) => {
      if (bookmarkedOnly && !item.bookmarked) return false;
      if (state.filters.specialty !== 'Todas' && item.specialty !== state.filters.specialty) return false;
      if (state.filters.difficulty !== 'Todos' && item.difficulty !== state.filters.difficulty) return false;
      if (state.filters.status !== 'Todos' && item.status !== state.filters.status) return false;
      if (state.filters.duration === 'short' && item.estimatedMinutes > 15) return false;
      if (state.filters.duration === 'medium' && (item.estimatedMinutes <= 15 || item.estimatedMinutes > 20)) return false;
      if (state.filters.duration === 'long' && item.estimatedMinutes <= 20) return false;
      if (search) {
        const hay = `${item.code} ${item.title} ${item.specialty} ${item.summary} ${item.difficulty}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }

  function renderExploreTab() {
    const items = getFilteredCases(false);
    return `
      <section class="cc-filters-bar">
        <div class="cc-specialties" role="group" aria-label="Filtrar por especialidade">
          ${SPECIALTIES.map((spec) => `
            <button
              type="button"
              class="cc-filter-tab ${state.filters.specialty === spec ? 'is-active' : ''}"
              data-filter-specialty="${escapeHtml(spec)}"
            >${escapeHtml(spec)}</button>
          `).join('')}
        </div>

        <div class="cc-select-row">
          <label class="cc-select-field">
            <span>Dificuldade</span>
            <select data-filter-difficulty>
              ${DIFFICULTIES.map((d) => `<option value="${escapeHtml(d)}" ${state.filters.difficulty === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
            </select>
          </label>
          <label class="cc-select-field">
            <span>Estado</span>
            <select data-filter-status>
              <option value="Todos" ${state.filters.status === 'Todos' ? 'selected' : ''}>Todos os estados</option>
              <option value="not_started" ${state.filters.status === 'not_started' ? 'selected' : ''}>Não iniciado</option>
              <option value="in_progress" ${state.filters.status === 'in_progress' ? 'selected' : ''}>Em andamento</option>
              <option value="completed" ${state.filters.status === 'completed' ? 'selected' : ''}>Concluído</option>
            </select>
          </label>
          <label class="cc-select-field">
            <span>Duração</span>
            <select data-filter-duration>
              <option value="Todas" ${state.filters.duration === 'Todas' ? 'selected' : ''}>Qualquer duração</option>
              <option value="short" ${state.filters.duration === 'short' ? 'selected' : ''}>Até 15 min</option>
              <option value="medium" ${state.filters.duration === 'medium' ? 'selected' : ''}>16 – 20 min</option>
              <option value="long" ${state.filters.duration === 'long' ? 'selected' : ''}>Mais de 20 min</option>
            </select>
          </label>
        </div>
      </section>

      <div class="cc-results-head">
        <h2>Biblioteca de Casos Clínicos</h2>
        <span>${items.length} caso(s) encontrado(s)</span>
      </div>

      <div class="cc-grid">
        ${items.length
          ? items.map(renderCaseCard).join('')
          : '<div class="cc-empty">Nenhum caso corresponde aos filtros selecionados. Ajuste a especialidade ou o termo de pesquisa.</div>'}
      </div>
    `;
  }

  function renderSimulationsTab() {
    const active = state.sessions.filter((s) => s.status === 'in_progress');
    const completed = state.sessions.filter((s) => s.status === 'completed');

    return `
      <div class="cc-simulations-stack">
        <section class="cc-section-panel">
          <header class="cc-section-head">
            <h2>Simulações em Andamento</h2>
            <span>${active.length}</span>
          </header>
          ${active.length ? `
            <div class="cc-session-list">
              ${active.map((s) => `
                <article class="cc-session-row">
                  <div>
                    <span class="cc-card__meta">${escapeHtml(s.caseCode)} · ${escapeHtml(s.specialty)} · ${s.mode === 'study' ? 'Estudo' : s.mode === 'challenge' ? 'Desafio' : 'Simulação'} · Etapa ${s.currentStage}/8</span>
                    <h3>${escapeHtml(s.title)}</h3>
                    <small>Última atividade: ${escapeHtml(formatDate(s.updatedAt))}</small>
                  </div>
                  <button type="button" class="cc-btn cc-btn--primary" data-open-session="${escapeHtml(s.id)}">Retomar</button>
                </article>
              `).join('')}
            </div>
          ` : '<p class="cc-empty-inline">Não tem simulações em curso neste momento. Inicie um caso em "Explorar casos".</p>'}
        </section>

        <section class="cc-section-panel">
          <header class="cc-section-head">
            <h2>Simulações Concluídas</h2>
            <span>${completed.length}</span>
          </header>
          ${completed.length ? `
            <div class="cc-session-list">
              ${completed.map((s) => `
                <article class="cc-session-row">
                  <div>
                    <span class="cc-card__meta">${escapeHtml(s.caseCode)} · ${escapeHtml(s.specialty)} · ${s.mode === 'study' ? 'Estudo' : s.mode === 'challenge' ? 'Desafio' : 'Simulação'} · Custo exames: ${s.totalExamCost} u.c.</span>
                    <h3>${escapeHtml(s.title)}</h3>
                    <small>Concluído em ${escapeHtml(formatDate(s.completedAt))} · ${escapeHtml(s.performanceTier || '')}</small>
                  </div>
                  <div class="cc-session-row__right">
                    <strong class="cc-session-score">${s.overallScore ?? 0}%</strong>
                    <button type="button" class="cc-btn cc-btn--ghost" data-open-session="${escapeHtml(s.id)}">Ver Relatório</button>
                  </div>
                </article>
              `).join('')}
            </div>
          ` : '<p class="cc-empty-inline">Ainda não concluiu nenhuma simulação clínica.</p>'}
        </section>
      </div>
    `;
  }

  function renderBookmarksTab() {
    const items = getFilteredCases(true);
    return `
      <div class="cc-results-head">
        <h2>Casos Guardados</h2>
        <span>${items.length} guardado(s)</span>
      </div>
      <div class="cc-grid">
        ${items.length
          ? items.map(renderCaseCard).join('')
          : '<div class="cc-empty">Ainda não guardou nenhum caso clínico. Use o ícone de marcador nos cartões para organizar os seus casos prioritários.</div>'}
      </div>
    `;
  }

  function renderPerformanceTab() {
    const perf = state.performance;
    if (!perf) {
      return '<div class="cc-empty">A carregar métricas de desempenho…</div>';
    }
    const pillarKeys = Object.keys(PILLAR_LABELS);
    return `
      <div class="cc-perf-grid">
        <section class="cc-section-panel">
          <header class="cc-section-head">
            <h2>Média por Competência Clínica</h2>
            <span>${perf.totalEvaluations} avaliação(ões)</span>
          </header>
          <div class="cc-pillars-list">
            ${pillarKeys.map((key) => {
              const val = Number(perf.pillarAverages?.[key] || 0);
              return `
                <div class="cc-pillar-row">
                  <div class="cc-pillar-row__head">
                    <span>${escapeHtml(PILLAR_LABELS[key])}</span>
                    <strong>${val}%</strong>
                  </div>
                  <div class="sim-pillar-track"><i style="width:${val}%"></i></div>
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <section class="cc-section-panel">
          <header class="cc-section-head">
            <h2>Cobertura nas 12 Especialidades</h2>
            <span>${perf.summary?.completedCount || 0}/${perf.summary?.totalCases || 12} casos</span>
          </header>
          <div class="cc-spec-table">
            ${(perf.specialtyStats || []).map((row) => `
              <div class="cc-spec-row">
                <span>${escapeHtml(row.specialty)}</span>
                <span class="cc-spec-row__nums">
                  ${row.completedCount}/${row.totalCases} concluído(s)
                  ${row.averageScore !== null ? ` · <strong>${row.averageScore}%</strong>` : ' · —'}
                </span>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  }

  function renderLaunchModal() {
    const item = state.launchModalCase;
    if (!item) return '';
    return `
      <div class="cc-modal" role="dialog" aria-modal="true" aria-labelledby="cc-launch-title">
        <div class="cc-modal__backdrop" data-close-launch></div>
        <div class="cc-modal__dialog">
          <header class="cc-modal__head">
            <div>
              <span class="cc-card__meta">${escapeHtml(item.code)} · ${escapeHtml(item.specialty)} · ${escapeHtml(item.difficulty)}</span>
              <h2 id="cc-launch-title">${escapeHtml(item.title)}</h2>
            </div>
            <button type="button" class="cc-modal__close" data-close-launch aria-label="Fechar">×</button>
          </header>

          <p class="cc-modal__desc">${escapeHtml(item.summary)}</p>

          <div class="cc-modes-grid">
            <label class="cc-mode-option ${state.launchMode === 'study' ? 'is-selected' : ''}">
              <input type="radio" name="simMode" value="study" ${state.launchMode === 'study' ? 'checked' : ''} />
              <strong>Modo de Estudo</strong>
              <small>Exploração livre de todas as categorias clínicas, acesso imediato às interpretações pedagógicas dos exames e tutoria aberta.</small>
            </label>
            <label class="cc-mode-option ${state.launchMode === 'simulation' ? 'is-selected' : ''}">
              <input type="radio" name="simMode" value="simulation" ${state.launchMode === 'simulation' ? 'checked' : ''} />
              <strong>Modo de Simulação</strong>
              <small>Progressão realista em 8 etapas sem revelação antecipada do diagnóstico. Só descobre os dados que investigar ou solicitar.</small>
            </label>
            <label class="cc-mode-option ${state.launchMode === 'challenge' ? 'is-selected' : ''}">
              <input type="radio" name="simMode" value="challenge" ${state.launchMode === 'challenge' ? 'checked' : ''} />
              <strong>Modo de Desafio</strong>
              <small>Avaliação cronometrada com pontuação de eficiência diagnóstica, classificação de desempenho e comparação detalhada.</small>
            </label>
          </div>

          ${state.launchMode === 'challenge' ? `
            <div class="cc-challenge-config">
              <label>
                <span>Duração do Desafio (15 a 25 min): <strong>${state.launchChallengeMinutes} min</strong></span>
                <input type="range" min="15" max="25" step="1" value="${state.launchChallengeMinutes}" data-challenge-slider />
              </label>
            </div>
          ` : ''}

          <footer class="cc-modal__foot">
            <button type="button" class="cc-btn cc-btn--ghost" data-close-launch>Cancelar</button>
            <button type="button" class="cc-btn cc-btn--primary" data-confirm-launch>Iniciar Simulação →</button>
          </footer>
        </div>
      </div>
    `;
  }

  function renderErrorBanner() {
    if (!state.actionError) return '';
    return `
      <div class="cc-error-banner" role="alert">
        <span>${escapeHtml(state.actionError)}</span>
        <button type="button" data-dismiss-error aria-label="Fechar aviso">×</button>
      </div>
    `;
  }

  function render() {
    if (state.activeSessionState) {
      rootElement.innerHTML = `<div class="page clinical-page criza-cases">${renderErrorBanner()}${renderSimulationWorkspace(state.activeSessionState, { tutorPending: state.tutorPending })}</div>`;
      syncChallengeTimerLoop();
      const scrollEl = rootElement.querySelector('[data-tutor-scroll]');
      if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight;
      return;
    }

    stopTimer();
    const s = state.summary;

    let tabBody = '';
    if (state.loading) {
      tabBody = '<div class="cc-empty">A carregar biblioteca de casos clínicos…</div>';
    } else if (state.error) {
      tabBody = `<div class="cc-empty">${escapeHtml(state.error)}</div>`;
    } else if (state.activeTab === 'explore') {
      tabBody = renderExploreTab();
    } else if (state.activeTab === 'simulations') {
      tabBody = renderSimulationsTab();
    } else if (state.activeTab === 'bookmarks') {
      tabBody = renderBookmarksTab();
    } else {
      tabBody = renderPerformanceTab();
    }

    rootElement.innerHTML = `
      <div class="page clinical-page criza-cases">
        <header class="cc-hero">
          <div class="cc-hero__top">
            <div class="cc-hero__title">
              <h1>Casos Clínicos</h1>
              <p>Simulações médicas progressivas em 8 etapas com investigação seletiva, prescrição racional de exames e avaliação multiagente.</p>
            </div>
            <div class="cc-hero__controls">
              <label class="cc-search">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                <input type="search" value="${escapeHtml(state.filters.search)}" placeholder="Pesquisar caso, sintoma ou especialidade…" data-search-input />
              </label>
              <button type="button" class="cc-btn cc-btn--primary" data-random-case>Iniciar Caso Aleatório</button>
            </div>
          </div>

          <div class="cc-kpis">
            <article class="cc-kpi">
              <span>Casos Concluídos</span>
              <strong>${s.completedCount} <small>/ ${s.totalCases}</small></strong>
            </article>
            <article class="cc-kpi">
              <span>Pontuação Média</span>
              <strong>${s.averageScore}%</strong>
            </article>
            <article class="cc-kpi">
              <span>Progresso Global</span>
              <strong>${s.progressPercent}%</strong>
              <div class="cc-kpi__bar"><i style="width:${s.progressPercent}%"></i></div>
            </article>
          </div>
        </header>

        <nav class="cc-tabs" aria-label="Secções de Casos Clínicos">
          <button type="button" class="cc-tab ${state.activeTab === 'explore' ? 'is-active' : ''}" data-tab="explore">Explorar casos</button>
          <button type="button" class="cc-tab ${state.activeTab === 'simulations' ? 'is-active' : ''}" data-tab="simulations">Minhas simulações (${state.sessions.length})</button>
          <button type="button" class="cc-tab ${state.activeTab === 'bookmarks' ? 'is-active' : ''}" data-tab="bookmarks">Casos guardados (${s.bookmarksCount})</button>
          <button type="button" class="cc-tab ${state.activeTab === 'performance' ? 'is-active' : ''}" data-tab="performance">Meu desempenho</button>
        </nav>

        <main class="cc-main">
          ${renderErrorBanner()}
          ${tabBody}
        </main>

        ${renderLaunchModal()}
      </div>
    `;
  }

  async function refreshCatalogData() {
    try {
      const [casesData, sessionsData, perfData] = await Promise.all([
        fetchClinicalCases(),
        fetchUserClinicalSessions(),
        fetchClinicalPerformance(),
      ]);
      state.cases = casesData.cases || [];
      state.summary = casesData.summary || state.summary;
      state.sessions = sessionsData.sessions || [];
      state.performance = perfData;
      syncSolvedCasesFromPerformance(perfData?.recentEvaluations || []);
      state.error = '';
    } catch (err) {
      state.error = err?.message || 'Não foi possível carregar os casos clínicos.';
    } finally {
      state.loading = false;
      render();
    }
  }

  async function openSessionById(sessionId) {
    try {
      const sessionView = await fetchClinicalSession(sessionId);
      state.activeSessionState = sessionView;
      setSavedActiveSessionId(sessionView.session.id);
      render();
    } catch (_) {
      setSavedActiveSessionId('');
      await refreshCatalogData();
    }
  }

  function collectStageDraftsFromDom() {
    const sess = state.activeSessionState?.session;
    if (!sess) return null;
    const responses = JSON.parse(JSON.stringify(sess.responses || {}));
    responses.hypotheses ||= { primary: '', selectedOptions: [], justification: '', differentials: '' };
    responses.diagnosis ||= { finalDiagnosis: '', justification: '' };
    responses.treatment ||= {};

    rootElement.querySelectorAll('[data-draft-field]').forEach((el) => {
      responses[el.dataset.draftField] = el.value;
    });
    rootElement.querySelectorAll('[data-hyp-field]').forEach((el) => {
      responses.hypotheses[el.dataset.hypField] = el.value;
    });
    const hypChecks = rootElement.querySelectorAll('[data-hyp-option]');
    if (hypChecks.length) {
      responses.hypotheses.selectedOptions = [...hypChecks].filter((cb) => cb.checked).map((cb) => cb.value);
    }
    rootElement.querySelectorAll('[data-diag-field]').forEach((el) => {
      responses.diagnosis[el.dataset.diagField] = el.value;
    });
    rootElement.querySelectorAll('[data-tx-field]').forEach((el) => {
      responses.treatment[el.dataset.txField] = el.value;
    });

    sess.responses = responses;
    return responses;
  }

  rootElement.addEventListener('input', (event) => {
    const target = event.target;
    if (target.matches('[data-search-input]')) {
      state.filters.search = target.value;
      const main = rootElement.querySelector('.cc-main');
      if (main && state.activeTab === 'explore') {
        main.innerHTML = renderExploreTab();
        rootElement.querySelector('[data-search-input]')?.focus();
      } else if (main && state.activeTab === 'bookmarks') {
        main.innerHTML = renderBookmarksTab();
      }
      return;
    }
    if (target.matches('[data-challenge-slider]')) {
      state.launchChallengeMinutes = Number(target.value) || 20;
      const labelStrong = target.closest('label')?.querySelector('strong');
      if (labelStrong) labelStrong.textContent = `${state.launchChallengeMinutes} min`;
    }
  }, { signal: events.signal });

  rootElement.addEventListener('change', (event) => {
    const target = event.target;
    if (target.matches('[data-filter-difficulty]')) {
      state.filters.difficulty = target.value;
      render();
      return;
    }
    if (target.matches('[data-filter-status]')) {
      state.filters.status = target.value;
      render();
      return;
    }
    if (target.matches('[data-filter-duration]')) {
      state.filters.duration = target.value;
      render();
      return;
    }
    if (target.matches('input[name="simMode"]')) {
      state.launchMode = target.value;
      render();
      return;
    }
    if (target.matches('[data-hyp-option]')) {
      target.closest('.sim-check-option')?.classList.toggle('is-checked', target.checked);
      collectStageDraftsFromDom();
    }
  }, { signal: events.signal });

  rootElement.addEventListener('submit', async (event) => {
    const form = event.target;
    const session = state.activeSessionState?.session;
    if (!session) return;

    if (form.matches('[data-patient-qa-form]')) {
      event.preventDefault();
      const input = form.elements.question;
      const question = String(input?.value || '').trim();
      if (!question || state.busyAction) return;
      state.busyAction = true;
      state.actionError = '';
      collectStageDraftsFromDom();
      try {
        state.activeSessionState = await investigateClinicalSession(session.id, { type: 'question', question });
      } catch (err) {
        state.actionError = err?.message || 'Erro de comunicação ao questionar o paciente.';
      } finally {
        state.busyAction = false;
        render();
      }
      return;
    }

    if (form.matches('[data-tutor-form]')) {
      event.preventDefault();
      const msgInput = form.elements.message;
      const agentSelect = form.elements.targetAgent;
      const message = String(msgInput?.value || '').trim();
      if (!message || state.tutorPending) return;
      collectStageDraftsFromDom();
      state.actionError = '';
      state.tutorPending = true;
      render();
      try {
        state.activeSessionState = await askClinicalTutor(session.id, {
          message,
          targetAgent: agentSelect?.value || '',
        });
      } catch (err) {
        state.actionError = err?.message || 'Erro de comunicação ao contactar o Tutor Clínico.';
      } finally {
        state.tutorPending = false;
        render();
      }
    }
  }, { signal: events.signal });

  rootElement.addEventListener('click', async (event) => {
    const target = event.target.closest('button');
    if (!target) return;

    if (target.hasAttribute('data-dismiss-error')) {
      state.actionError = '';
      render();
      return;
    }

    try {
      // Catalog controls
      if (target.dataset.tab) {
        state.activeTab = target.dataset.tab;
        state.actionError = '';
        render();
        return;
      }
      if (target.dataset.filterSpecialty) {
        state.filters.specialty = target.dataset.filterSpecialty;
        render();
        return;
      }
      if (target.dataset.toggleBookmark) {
        state.actionError = '';
        const caseId = target.dataset.toggleBookmark;
        const res = await toggleClinicalBookmark(caseId);
        const item = state.cases.find((c) => c.id === caseId);
        if (item) item.bookmarked = res.bookmarked;
        state.summary.bookmarksCount = res.bookmarksCount;
        render();
        return;
      }
      if (target.dataset.launchCase) {
        const item = state.cases.find((c) => c.id === target.dataset.launchCase);
        if (item) {
          state.launchModalCase = item;
          state.launchMode = 'simulation';
          state.launchChallengeMinutes = item.challengeMinutes || 20;
          render();
        }
        return;
      }
      if (target.hasAttribute('data-random-case')) {
        const pool = state.cases.filter((c) => c.status !== 'completed');
        const source = pool.length ? pool : state.cases;
        if (source.length) {
          const picked = source[Math.floor(Math.random() * source.length)];
          state.launchModalCase = picked;
          state.launchMode = 'simulation';
          state.launchChallengeMinutes = picked.challengeMinutes || 20;
          render();
        }
        return;
      }
      if (target.hasAttribute('data-close-launch')) {
        state.launchModalCase = null;
        render();
        return;
      }
      if (target.hasAttribute('data-confirm-launch') && state.launchModalCase) {
        state.actionError = '';
        const chosen = state.launchModalCase;
        state.launchModalCase = null;
        const sessionView = await startClinicalSession({
          caseId: chosen.id,
          mode: state.launchMode,
          challengeMinutes: state.launchMode === 'challenge' ? state.launchChallengeMinutes : null,
          forceNew: true,
        });
        state.activeSessionState = sessionView;
        setSavedActiveSessionId(sessionView.session.id);
        render();
        return;
      }
      if (target.dataset.openSession) {
        state.actionError = '';
        await openSessionById(target.dataset.openSession);
        return;
      }

      // Active simulation controls
      const session = state.activeSessionState?.session;
      if (!session) return;

      if (target.hasAttribute('data-sim-back')) {
        state.actionError = '';
        collectStageDraftsFromDom();
        await updateClinicalStage(session.id, {
          responses: session.responses,
          timerRemainingSeconds: session.timerRemainingSeconds,
        }).catch(() => {});
        stopTimer();
        state.activeSessionState = null;
        setSavedActiveSessionId('');
        state.loading = true;
        render();
        await refreshCatalogData();
        return;
      }

      if (target.hasAttribute('data-timer-toggle') && session.mode === 'challenge') {
        state.actionError = '';
        collectStageDraftsFromDom();
        state.activeSessionState = await updateClinicalStage(session.id, {
          responses: session.responses,
          timerRemainingSeconds: session.timerRemainingSeconds,
          timerPaused: !session.timerPaused,
        });
        render();
        return;
      }

      if (target.dataset.goStage) {
        state.actionError = '';
        const nextStage = Number(target.dataset.goStage);
        const responses = collectStageDraftsFromDom();
        state.activeSessionState = await updateClinicalStage(session.id, {
          nextStage,
          responses,
          timerRemainingSeconds: session.timerRemainingSeconds,
        });
        render();
        return;
      }

      if (target.dataset.investigateAnamnesis) {
        state.actionError = '';
        collectStageDraftsFromDom();
        state.activeSessionState = await investigateClinicalSession(session.id, {
          type: 'anamnesis',
          category: target.dataset.investigateAnamnesis,
        });
        render();
        return;
      }

      if (target.dataset.quickPatientQ) {
        state.actionError = '';
        collectStageDraftsFromDom();
        state.activeSessionState = await investigateClinicalSession(session.id, {
          type: 'question',
          question: target.dataset.quickPatientQ,
        });
        render();
        return;
      }

      if (target.hasAttribute('data-request-vitals')) {
        state.actionError = '';
        collectStageDraftsFromDom();
        state.activeSessionState = await investigateClinicalSession(session.id, { type: 'vitals' });
        render();
        return;
      }

      if (target.dataset.investigatePhysical) {
        state.actionError = '';
        collectStageDraftsFromDom();
        state.activeSessionState = await investigateClinicalSession(session.id, {
          type: 'physical',
          maneuver: target.dataset.investigatePhysical,
        });
        render();
        return;
      }

      if (target.dataset.orderExam) {
        state.actionError = '';
        collectStageDraftsFromDom();
        state.activeSessionState = await orderClinicalExam(session.id, target.dataset.orderExam);
        render();
        return;
      }

      if (target.dataset.tutorPrompt) {
        if (state.tutorPending) return;
        collectStageDraftsFromDom();
        state.actionError = '';
        state.tutorPending = true;
        render();
        try {
          state.activeSessionState = await askClinicalTutor(session.id, {
            message: target.dataset.tutorPrompt,
          });
        } catch (err) {
          state.actionError = err?.message || 'Erro de comunicação ao contactar o Tutor Clínico.';
        } finally {
          state.tutorPending = false;
          render();
        }
        return;
      }

      if (target.hasAttribute('data-finalize-case')) {
        state.actionError = '';
        const responses = collectStageDraftsFromDom();
        target.disabled = true;
        target.textContent = 'A avaliar simulação…';
        try {
          const result = await finalizeClinicalSession(session.id, {
            responses,
            timerRemainingSeconds: session.timerRemainingSeconds,
          });
          state.activeSessionState = result;
          saveSolvedCase({
            id: result.caseData.id,
            title: result.caseData.title,
            specialty: result.caseData.specialty,
            difficulty: result.caseData.difficulty,
            score: result.session.evaluation?.overallScore || 0,
            completedAt: result.session.completedAt,
          });
          render();
        } catch (err) {
          target.disabled = false;
          target.textContent = err?.message ? `Erro: ${err.message} (Tentar novamente)` : 'Submeter para Avaliação Final →';
        }
        return;
      }

      if (target.hasAttribute('data-retry-case')) {
        state.actionError = '';
        const caseId = state.activeSessionState.caseData.id;
        const mode = state.activeSessionState.session.mode;
        const challengeMinutes = state.activeSessionState.caseData.challengeMinutes;
        const sessionView = await startClinicalSession({ caseId, mode, challengeMinutes, forceNew: true });
        state.activeSessionState = sessionView;
        setSavedActiveSessionId(sessionView.session.id);
        render();
        return;
      }

      if (target.hasAttribute('data-handoff-assistant')) {
        const c = state.activeSessionState.caseData;
        const score = state.activeSessionState.session.evaluation?.overallScore ?? 0;
        setSelectedAgent('clinical_reasoning');
        queuePrompt(`Acabei de concluir o caso "${c.title}" (${c.specialty}) com ${score}% no CRIZA AI. Ajuda-me a rever os pontos-chave do diagnóstico diferencial e da conduta terapêutica.`);
        const router = window.criza?.router;
        if (router && typeof router.navigate === 'function') router.navigate('/assistant');
        else window.location.href = '/assistant';
        return;
      }

      if (target.hasAttribute('data-handoff-lab')) {
        const router = window.criza?.router;
        if (router && typeof router.navigate === 'function') router.navigate('/laboratory');
        else window.location.href = '/laboratory';
      }
    } catch (err) {
      state.actionError = err?.message || 'Erro de comunicação com o servidor.';
      render();
    }
  }, { signal: events.signal });

  // Initial load: restore active simulation if persisted, then catalog
  render();
  const savedSessionId = getSavedActiveSessionId();
  if (savedSessionId) {
    openSessionById(savedSessionId);
  } else {
    refreshCatalogData();
  }
}
