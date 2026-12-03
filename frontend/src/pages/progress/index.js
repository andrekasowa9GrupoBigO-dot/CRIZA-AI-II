import './progress.css';
import { getClinicalSummary } from '../../stores/progress/clinicalProgressStore.js';
import { getAcademySummary, getAcademyProgress } from '../../stores/academy/academyProgressStore.js';
import { listConversations } from '../../stores/session/conversationIndexStore.js';
import { getTrainingDocuments, getTrainingStats } from '../../services/trainingApi.js';
import { setSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { queuePrompt } from '../../stores/session/handoffStore.js';

const MOTTO = 'ESTUDE <span>•</span> APRENDA <span>•</span> EVOLUA COM CRIZA';

const SPECIALTIES = [
  { name: 'Anatomia e Fisiologia', moduleKeys: ['anatomia', 'cardiovascular', 'respiratorio', 'nervoso'], agents: ['anatomy'], cases: ['anatomia'], route: '/academy' },
  { name: 'Farmacologia', moduleKeys: ['farmacologia', 'beta-lactamicos', 'farmacocinetica'], agents: ['pharmacology'], cases: ['farmacologia'], route: '/academy' },
  { name: 'Patologia', moduleKeys: ['patologia'], agents: ['pathology'], cases: ['patologia'], route: '/academy' },
  { name: 'Obstetrícia', moduleKeys: ['obstetricia'], agents: ['obstetrics'], cases: ['obstetrícia', 'obstetricia'], route: '/academy' },
  { name: 'Competências Clínicas', moduleKeys: ['semiologia', 'clinical'], agents: ['clinical_skills'], cases: ['clínica', 'clinica', 'semiologia'], route: '/clinical-cases' },
  { name: 'Raciocínio Clínico', moduleKeys: ['raciocinio'], agents: ['clinical_reasoning', 'research'], cases: ['raciocínio', 'raciocinio'], route: '/clinical-cases' },
];

const ART = {
  cases: `<svg viewBox="0 0 200 120" aria-hidden="true"><defs><radialGradient id="pr-cases-bg" cx="50%" cy="32%" r="72%"><stop offset="0" stop-color="#3d1b2b"/><stop offset="1" stop-color="#08111c"/></radialGradient><radialGradient id="pr-cases-core" cx="34%" cy="24%" r="76%"><stop offset="0" stop-color="#fff1f2"/><stop offset=".3" stop-color="#fb7185"/><stop offset="1" stop-color="#9f1239"/></radialGradient></defs><rect width="200" height="120" fill="url(#pr-cases-bg)"/><ellipse cx="100" cy="106" rx="42" ry="7" fill="#020617" opacity=".55"/><path d="M100 90C70 68 58 50 68 38c8-10 22-6 27 2 5-8 19-12 27-2 10 12-2 30-22 52Z" fill="url(#pr-cases-core)"/><path d="M76 42c6-7 14-5 18 2" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".6"/><path d="M22 60h30l7-10 8 22 7-12h32" fill="none" stroke="#5eead4" stroke-width="2" opacity=".5"/></svg>`,
  learning: `<svg viewBox="0 0 200 120" aria-hidden="true"><defs><radialGradient id="pr-learn-bg" cx="50%" cy="30%" r="72%"><stop offset="0" stop-color="#123a4a"/><stop offset="1" stop-color="#071019"/></radialGradient><linearGradient id="pr-learn-book" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset=".55" stop-color="#14b8a6"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs><rect width="200" height="120" fill="url(#pr-learn-bg)"/><ellipse cx="100" cy="104" rx="54" ry="8" fill="#020617" opacity=".55"/><g transform="translate(100 58)"><path d="M-46-18c14-6 28-4 42 4v46c-14-8-28-10-42-4z" fill="url(#pr-learn-book)"/><path d="M46-18C32-24 18-22 4-14v46c14-8 28-10 42-4z" fill="#0f766e"/><path d="M4-14v46" stroke="#99f6e4" stroke-width="2"/></g><g fill="#a5f3fc" opacity=".55"><circle cx="36" cy="28" r="1.5"/><circle cx="164" cy="36" r="1.4"/></g></svg>`,
  quiz: `<svg viewBox="0 0 200 120" aria-hidden="true"><defs><radialGradient id="pr-quiz-bg" cx="50%" cy="30%" r="72%"><stop offset="0" stop-color="#142b2b"/><stop offset="1" stop-color="#071019"/></radialGradient><radialGradient id="pr-quiz-orb" cx="34%" cy="24%" r="76%"><stop offset="0" stop-color="#ecfeff"/><stop offset=".4" stop-color="#34d399"/><stop offset="1" stop-color="#065f46"/></radialGradient></defs><rect width="200" height="120" fill="url(#pr-quiz-bg)"/><ellipse cx="100" cy="104" rx="48" ry="8" fill="#020617" opacity=".55"/><circle cx="88" cy="58" r="36" fill="url(#pr-quiz-orb)"/><circle cx="76" cy="46" r="8" fill="#fff" opacity=".35"/><g transform="translate(126 62)"><rect x="-24" y="-16" width="48" height="32" rx="8" fill="#0b1b2b" stroke="#5eead4"/><path d="m-10 0 7 7 13-15" fill="none" stroke="#5eead4" stroke-width="3" stroke-linecap="round"/></g></svg>`,
  library: `<svg viewBox="0 0 200 120" aria-hidden="true"><defs><radialGradient id="pr-lib-bg" cx="50%" cy="30%" r="72%"><stop offset="0" stop-color="#133a4a"/><stop offset="1" stop-color="#071019"/></radialGradient><linearGradient id="pr-lib-doc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0f2fe"/><stop offset=".5" stop-color="#7dd3fc"/><stop offset="1" stop-color="#0369a1"/></linearGradient></defs><rect width="200" height="120" fill="url(#pr-lib-bg)"/><ellipse cx="100" cy="104" rx="48" ry="8" fill="#020617" opacity=".55"/><g transform="translate(100 56)"><rect x="-34" y="-34" width="68" height="72" rx="8" fill="url(#pr-lib-doc)"/><path d="M-20-16h40M-20-4h40M-20 8h28" stroke="#075985" stroke-width="3" stroke-linecap="round" opacity=".55"/><circle cx="30" cy="30" r="20" fill="none" stroke="#5eead4" stroke-width="4"/></g></svg>`,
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
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Data indisponível';
  try {
    return date.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (_) {
    return String(value);
  }
}

function clamp(value, max) {
  return Math.max(0, Math.min(max, Math.round(Number(value) || 0)));
}

export default function renderProgress(rootElement) {
  let documents = [];

  function snapshot() {
    const clinical = getClinicalSummary();
    const academy = getAcademySummary();
    const progress = getAcademyProgress();
    const conversations = listConversations();
    const docCount = documents.length;

    const xp = clamp(
      progress.completedModules.length * 40
      + progress.flashcards.reviewed * 10
      + progress.quizScores.length * 25
      + clinical.total * 60
      + docCount * 30
      + conversations.length * 15,
      9999,
    );
    const levelNumber = Math.max(1, Math.floor(xp / 200) + 1);
    const levelNames = ['Interno Explorador', 'Estagiário Dedicado', 'Residente em Formação', 'Especialista em Desenvolvimento', 'Mestre Clínico'];
    const levelName = levelNames[Math.min(levelNumber - 1, levelNames.length - 1)];
    const levelPercent = Math.round(((xp % 200) / 200) * 100);

    const specialties = SPECIALTIES.map((item) => {
      const modules = progress.completedModules.filter((key) => item.moduleKeys.some((part) => key.toLowerCase().includes(part)));
      const cases = clinical.cases.filter((entry) => item.cases.some((part) => String(entry.specialty || '').toLowerCase().includes(part)));
      const docs = documents.filter((doc) => item.agents.includes(doc.agent_name));
      const percent = clamp(
        (modules.length / 3) * 55
        + Math.min(cases.length, 3) * 12
        + Math.min(docs.length, 3) * 8,
        100,
      );
      return { ...item, percent, modules: modules.length, cases: cases.length, docs: docs.length };
    }).sort((a, b) => b.percent - a.percent);
    const weakest = specialties[specialties.length - 1];

    const achievements = [
      { name: 'Explorador Anatómico', detail: 'Conclua 1 módulo de Anatomia', done: progress.completedModules.some((key) => key.includes('anatomia') || key.includes('cardiovascular') || key.includes('nervoso')), target: '1 módulo' },
      { name: 'Primeiro Caso Resolvido', detail: 'Resolva a sua primeira simulação', done: clinical.total >= 1, target: '1 caso' },
      { name: 'Estudante Dedicado', detail: 'Conclua 5 aulas na Academia', done: progress.completedModules.length >= 5, target: `${Math.min(progress.completedModules.length, 5)}/5 aulas` },
      { name: 'Curador de Conhecimento', detail: 'Indexe 3 documentos', done: docCount >= 3, target: `${Math.min(docCount, 3)}/3 documentos` },
      { name: 'Mestre da Revisão', detail: 'Domine 10 flashcards', done: progress.flashcards.mastered >= 10, target: `${Math.min(progress.flashcards.mastered, 10)}/10 cartões` },
      { name: 'Raciocínio Afiado', detail: 'Alcance 70% de média em casos', done: clinical.average >= 70, target: `${clinical.average}% / 70%` },
    ];

    const activities = [
      ...clinical.cases.map((item) => ({ title: `Caso resolvido: ${item.title}`, detail: `${item.score}% • ${item.specialty || 'Geral'}`, date: item.completedAt, route: '/clinical-cases' })),
      ...progress.quizScores.slice(0, 4).map((item) => ({ title: `Quiz: ${item.topic || 'Revisão clínica'}`, detail: `${item.score}% de acerto`, date: item.date, route: '/academy' })),
      ...conversations.slice(0, 4).map((item) => ({ title: `Consulta: ${item.title}`, detail: 'Assistente Clínico', date: item.updatedAt, route: '/assistant' })),
      ...documents.slice(0, 4).map((item) => ({ title: `Documento: ${item.source_title}`, detail: `${item.chunk_count || 0} blocos indexados`, date: item.created_at, route: '/library' })),
    ].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 6);

    const metrics = [
      { art: 'cases', label: 'Casos Clínicos', value: `${clinical.total}`, detail: `${clinical.average}% de nota média • melhor ${clinical.cases.length ? Math.max(...clinical.cases.map((item) => item.score)) : 0}%` },
      { art: 'learning', label: 'Aulas & Trilhas', value: `${progress.completedModules.length}`, detail: `${progress.completedModules.length} módulos concluídos na Academia` },
      { art: 'quiz', label: 'Quizzes & Flashcards', value: `${progress.quizAverage}%`, detail: `${progress.flashcards.reviewed} cartões revistos • ${progress.flashcards.mastered} dominados` },
      { art: 'library', label: 'Base de Estudo & Consultas', value: `${docCount + conversations.length}`, detail: `${docCount} documentos • ${conversations.length} conversas` },
    ];

    return { clinical, academy, progress, conversations, xp, levelNumber, levelName, levelPercent, specialties, weakest, achievements, activities, metrics, docCount };
  }

  function medal(index, done) {
    const hues = [
      ['#5eead4', '#0f766e'], ['#fcd34d', '#b45309'], ['#a5b4fc', '#4338ca'],
      ['#6ee7b7', '#047857'], ['#f9a8d4', '#9d174d'], ['#7dd3fc', '#0369a1'],
    ];
    const [light, dark] = hues[index % hues.length];
    return `<svg class="pr-medal" viewBox="0 0 72 72" aria-hidden="true">
      <defs>
        <radialGradient id="pr-medal-${index}" cx="34%" cy="26%" r="76%"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
      </defs>
      <circle cx="36" cy="36" r="27" fill="${done ? `url(#pr-medal-${index})` : 'rgba(255,255,255,.05)'}" stroke="${done ? light : 'rgba(255,255,255,.12)'}" stroke-width="2"/>
      <path d="M36 18l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="${done ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.18)'}"/>
      ${done ? '<circle cx="27" cy="25" r="5" fill="#fff" opacity=".45"/>' : ''}
    </svg>`;
  }

  function render() {
    const data = snapshot();
    const { clinical, xp, levelNumber, levelName, levelPercent, specialties, weakest, achievements, activities, metrics } = data;

    const specialtyRows = specialties.map((item) => `
      <li class="pr-specialty">
        <div class="pr-specialty__head"><span>${escapeHtml(item.name)}</span><strong>${item.percent}%</strong></div>
        <div class="pr-bar"><i style="width:${item.percent}%"></i></div>
        <div class="pr-specialty__foot"><small>${item.modules} aulas • ${item.cases} casos • ${item.docs} documentos</small><button type="button" data-route="${item.route}">Praticar →</button></div>
      </li>`).join('');

    const achievementCards = achievements.map((item, index) => `
      <article class="pr-achievement${item.done ? ' is-unlocked' : ''}">
        ${medal(index, item.done)}
        <div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.done ? 'Conquista desbloqueada' : item.target)}</small></div>
      </article>`).join('');

    const activityMarkup = activities.length
      ? `<div class="pr-timeline">${activities.map((item) => `
          <article class="pr-event"><span class="pr-event__dot"></span><div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.detail)} • ${escapeHtml(formatDate(item.date))}</small></div><button type="button" data-route="${item.route}" aria-label="Abrir">→</button></article>`).join('')}</div>`
      : `<div class="pr-steps">
          <span><b>01</b> Conclua uma aula na Academia</span>
          <span><b>02</b> Resolva um caso clínico</span>
          <span><b>03</b> Carregue um documento de estudo</span>
        </div>`;

    rootElement.innerHTML = `
      <div class="page pr-page">
        <header class="pr-hero">
          <svg class="pr-hero__ecg" viewBox="0 0 420 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24h48l8-2 6-12 8 24 7-17 6 7h52l8-2 6-10 8 22 7-11 6 5h72l8-2 6-13 8 25 7-17 6 7h50" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>
          <div class="pr-hero__content">
            <p class="pr-hero__pill">● Nível ${levelNumber} • ${escapeHtml(levelName)}</p>
            <h1>Meu Progresso</h1>
            <p class="pr-hero__subtitle">Acompanhe a sua evolução clínica, domínio por especialidade e conquistas alcançadas.</p>
            <div class="pr-xp">
              <div class="pr-xp__head"><span>Experiência Académica</span><strong>${xp} XP</strong></div>
              <div class="pr-bar pr-bar--xp"><i style="width:${levelPercent}%"></i></div>
              <small>${levelPercent}% para o próximo nível</small>
            </div>
            <button type="button" class="pr-hero__cta" data-improve-plan>✦ Gerar Plano de Melhoria</button>
          </div>
          <div class="pr-hero__visual">
            <div class="criza-brand-lockup"><img class="criza-brand-lockup__img" src="/criza-logo.png" alt="Logótipo CRIZA AI" /><span class="criza-brand-lockup__name">CRIZA <span>AI</span></span></div>
            <p>${MOTTO}</p>
          </div>
        </header>

        <div class="pr-metrics">
          ${metrics.map((card) => `<article class="pr-metric">
            <div class="pr-metric__art">${ART[card.art]}</div>
            <div class="pr-metric__body"><span>${escapeHtml(card.label)}</span><strong>${escapeHtml(card.value)}</strong><small>${escapeHtml(card.detail)}</small></div>
          </article>`).join('')}
        </div>

        <div class="pr-columns">
          <section class="pr-panel">
            <header class="pr-panel__head"><div><small>Mapa de domínio</small><h2>Domínio por Especialidade</h2></div><span>${specialties.length} áreas</span></header>
            <ul class="pr-specialties">${specialtyRows}</ul>
          </section>
          <div class="pr-side">
            <section class="pr-panel">
              <header class="pr-panel__head"><div><small>Conquistas</small><h2>Conquistas Académicas</h2></div><span>${achievements.filter((item) => item.done).length}/6</span></header>
              <div class="pr-achievements">${achievementCards}</div>
            </section>
            <section class="pr-panel">
              <header class="pr-panel__head"><div><small>Actividade</small><h2>Registo Recente</h2></div><span>${activities.length}</span></header>
              ${activityMarkup}
            </section>
          </div>
        </div>

        <div class="pr-modal" data-plan-modal hidden>
          <div class="pr-modal__backdrop" data-close-plan></div>
          <div class="pr-modal__dialog">
            <header><div><small>Tutor Médico</small><h2>Plano de Melhoria Pessoal</h2></div><button type="button" data-close-plan aria-label="Fechar">×</button></header>
            <p>O seu progresso mostra <strong>${xp} XP</strong> e domínio médio de <strong>${Math.round(specialties.reduce((sum, item) => sum + item.percent, 0) / specialties.length)}%</strong>. A área com maior oportunidade é <strong>${escapeHtml(weakest.name)}</strong>.</p>
            <ol>
              <li>Reveja 2 módulos de ${escapeHtml(weakest.name)} na Academia.</li>
              <li>Resolva 1 caso clínico dessa especialidade.</li>
              <li>Resuma um documento relacionado com a Investigação Científica.</li>
            </ol>
            <button type="button" class="pr-hero__cta" data-ask-plan>Pedir aprofundamento ao Tutor Médico →</button>
          </div>
        </div>
      </div>`;
  }

  if (rootElement._progressAbort) rootElement._progressAbort.abort();
  const events = new AbortController();
  rootElement._progressAbort = events;

  rootElement.addEventListener('click', (event) => {
    const target = event.target.closest('[data-route], [data-improve-plan], [data-close-plan], [data-ask-plan]');
    if (!target) return;
    if (target.dataset.route) {
      const router = window.criza?.router;
      if (router && typeof router.navigate === 'function') router.navigate(target.dataset.route);
      else window.location.href = target.dataset.route;
      return;
    }
    const modal = rootElement.querySelector('[data-plan-modal]');
    if (target.hasAttribute('data-improve-plan')) { modal.hidden = false; return; }
    if (target.hasAttribute('data-close-plan')) { modal.hidden = true; return; }
    if (target.hasAttribute('data-ask-plan')) {
      const data = snapshot();
      setSelectedAgent('tutor');
      queuePrompt(`Cria um plano de melhoria personalizado para o meu progresso no CRIZA AI: ${data.xp} XP, ${data.clinical.total} casos resolvidos, ${data.progress.completedModules.length} módulos concluídos. Prioriza ${data.weakest.name}.`);
      const router = window.criza?.router;
      if (router && typeof router.navigate === 'function') router.navigate('/assistant');
      else window.location.href = '/assistant';
    }
  }, { signal: events.signal });

  render();

  Promise.allSettled([getTrainingDocuments(), getTrainingStats()]).then(([docsResult]) => {
    documents = docsResult.status === 'fulfilled' && Array.isArray(docsResult.value?.documents)
      ? docsResult.value.documents
      : [];
    render();
  });
}
