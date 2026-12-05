import './agents.css';
import { getHealth } from '../../services/api/agentService.js';
import { AGENT_OPTIONS, setSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { consumeTrainingAgent, queuePrompt } from '../../stores/session/handoffStore.js';
import { getTrainingStats, ingestPdf, ingestText } from '../../services/trainingApi.js';

const CATEGORIES = Object.freeze({
  academic: { label: 'Núcleo Académico & Pesquisa', color: '#14b8a6', short: 'Académico' },
  medical: { label: 'Especialidades Médicas', color: '#10b981', short: 'Especialidades' },
  multimodal: { label: 'Multimodal & Memória', color: '#f59e0b', short: 'Multimodal' },
});

const AGENT_META = {
  tutor: {
    category: 'academic',
    subtitle: 'Ensino médico e explicações',
    description: 'Explica conceitos clínicos e fisiológicos de forma didática e próxima, com analogias claras, resumos de estudo e acompanhamento passo a passo.',
    examples: [
      'Explica a fisiologia do coração como se eu fosse estudante de primeiro ano',
      'Faz-me um resumo rápido dos principais nervos do membro superior',
      'Qual a diferença entre sinal e sintoma? Dá um exemplo clínico',
    ],
  },
  research: {
    category: 'academic',
    subtitle: 'Evidência e diretrizes',
    description: 'Pesquisa e sintetiza evidência científica, fisiopatologia e diretrizes clínicas, assinalando níveis de evidência, limitações e lacunas do conhecimento.',
    examples: [
      'Resumo as diretrizes actuais para rastreio do cancro do cólon',
      'Compara duas evidências sobre o uso de beta-bloqueantes na insuficiência cardíaca',
      'O que diz a literatura sobre a fisiopatologia da sepse?',
    ],
  },
  anatomy: {
    category: 'academic',
    subtitle: 'Anatomia e fisiologia',
    description: 'Descreve estruturas anatómicas, relações espaciais e funções fisiológicas com terminologia oficial e latina, correlacionando com o Laboratório 3D.',
    examples: [
      'Descreve a anatomia do fígado e as suas relações com o estômago',
      'Qual o trajecto do nervo facial e quais os seus ramos principais?',
      'Explica a fisiologia da respiração alveolar em termos simples',
    ],
  },
  clinical_skills: {
    category: 'medical',
    subtitle: 'Semiologia e exame físico',
    description: 'Ensina anamnese dirigida, técnicas de exame físico e procedimentos clínicos passo a passo, com ênfase na comunicação médico-paciente e nos sinais de alarme.',
    examples: [
      'Como devo fazer a auscultação cardíaca num doente em consulta?',
      'Dá-me um guião de anamnese para dor torácica aguda',
      'Quais os achados esperados na palpação abdominal normal?',
    ],
  },
  pharmacology: {
    category: 'medical',
    subtitle: 'Fármacos e interações',
    description: 'Analisa mecanismos de acção, farmacocinética, farmacodinâmica, posologia, efeitos adversos, contraindicações e interações, com atenção a populações especiais.',
    examples: [
      'Explica o mecanismo de acção da metformina e os seus efeitos adversos',
      'Quais as interações relevantes entre varfarina e anti-inflamatórios?',
      'Como ajustar a dose de um fármaco em insuficiência renal?',
    ],
  },
  obstetrics: {
    category: 'medical',
    subtitle: 'Saúde materna e fetal',
    description: 'Aborda fisiologia da gestação, acompanhamento pré-natal, trabalho de parto, puerpério e urgências obstétricas, com atenção explícita a sinais de alarme.',
    examples: [
      'Quais os sinais de alarme numa grávida com dor abdominal?',
      'Explica o acompanhamento pré-natal no terceiro trimestre',
      'O que avaliar perante uma suspeita de pré-eclampsia?',
    ],
  },
  pathology: {
    category: 'medical',
    subtitle: 'Fisiopatologia e doença',
    description: 'Explica mecanismos de doença, alterações celulares e histopatológicas, etiologia e evolução clínica, correlacionando achados morfológicos com manifestações clínicas.',
    examples: [
      'Qual a fisiopatologia da aterosclerose e as suas consequências?',
      'Explica a cascata inflamatória na pneumonia bacteriana',
      'Como se relacionam necrosis e apoptose nos tecidos?',
    ],
  },
  clinical_reasoning: {
    category: 'medical',
    subtitle: 'Raciocínio e diagnóstico diferencial',
    description: 'Analisa casos clínicos, constrói diagnósticos diferenciais hierarquizados, identifica red flags e integra história, exame físico e exames complementares.',
    examples: [
      'Dor torácica em jovem de 22 anos: qual o diferencial prioritário?',
      'Monta um raciocínio clínico para febre persistente com perda de peso',
      'Quais os exames iniciais perante dispneia súbita?',
    ],
  },
  visualization_3d: {
    category: 'multimodal',
    subtitle: 'Anatomia espacial em 3D',
    description: 'Explica localização, relações topográficas e orientação de estruturas no Laboratório 3D, activando o foco do órgão quando o utilizador pede para ver ou explorar.',
    examples: [
      'Mostre o coração em 3D e explique as suas câmaras',
      'Foca o fígado no laboratório e descreve os seus lobos',
      'Como se orientam os pulmões no tórax em vista anterior?',
    ],
  },
  vision: {
    category: 'multimodal',
    subtitle: 'Imagens e gestos médicos',
    description: 'Interpreta imagens médicas, radiografias e exames visuais, descrevendo achados e limitações, e apoia a interação gestual no laboratório.',
    examples: [
      'Analisa esta radiografia de tórax e descreve os achados',
      'Quais as diferenças entre uma TC e uma RM no estudo cerebral?',
      'Como identificar um derrame pleural numa imagem?',
    ],
  },
  voice: {
    category: 'multimodal',
    subtitle: 'Explicações em voz alta',
    description: 'Produz explicações claras, naturais e fluidas, optimizadas para síntese de voz: frases curtas, pausas lógicas e sem símbolos Markdown.',
    examples: [
      'Explica em voz alta o ciclo cardíaco em duas frases',
      'Diz-me um resumo falado sobre a fisiologia do sono',
      'Como descreverias a ansiedade ao ouvido de um doente?',
    ],
  },
  automation_memory: {
    category: 'multimodal',
    subtitle: 'Memória e organização de estudo',
    description: 'Organiza a memória da sessão, cria resumos, flashcards clínicos e planos de progresso, reescrevendo o conteúdo de forma estruturada e fácil de revisar.',
    examples: [
      'Cria 5 flashcards sobre farmacologia cardiovascular',
      'Faz um resumo do que falámos nesta sessão',
      'Monta um plano de estudo de 30 minutos sobre anatomia do tórax',
    ],
  },
};

const AGENT_ICONS = {
  tutor: '<path d="M8 18c8-4 16-4 24 0v28c-8-4-16-4-24 0z"/><path d="M56 18c-8-4-16-4-24 0v28c8-4 16-4 24 0z"/><path d="M32 18v28"/><path d="m8 14 24-8 24 8-24 8z"/>',
  research: '<path d="M22 10h20v10H22z"/><path d="M26 20v8l10 18a6 6 0 0 0 11-3l-8-15V20"/><circle cx="45" cy="36" r="7"/><path d="M12 54h40"/>',
  anatomy: '<path d="M32 54S10 42 10 25a12 12 0 0 1 22-6 12 12 0 0 1 22 6c0 17-22 29-22 29z"/><path d="M14 28h10l5-8 7 16 5-9h9"/>',
  clinical_skills: '<path d="M18 12v14a12 12 0 0 0 24 0V12"/><path d="M30 38v6a10 10 0 0 0 20 0v-4"/><circle cx="50" cy="36" r="4"/><path d="M14 12h8M38 12h8"/>',
  pharmacology: '<rect x="10" y="24" width="44" height="20" rx="10" transform="rotate(-35 32 34)"/><path d="M24 26 42 44"/><circle cx="27" cy="29" r="2"/><circle cx="38" cy="40" r="2"/>',
  obstetrics: '<circle cx="34" cy="24" r="12"/><path d="M22 46c4-9 20-11 26 0"/><path d="M27 22q4-4 8 0M37 22q4-4 8 0"/><path d="M31 28q4 4 8 0"/>',
  pathology: '<circle cx="23" cy="23" r="10"/><circle cx="44" cy="36" r="12"/><circle cx="20" cy="46" r="7"/><circle cx="23" cy="23" r="3"/><circle cx="44" cy="36" r="4"/><circle cx="20" cy="46" r="2"/>',
  clinical_reasoning: '<rect x="16" y="12" width="32" height="44" rx="4"/><path d="M24 12V8h16v4"/><path d="M25 27a7 7 0 1 1 10 6v4"/><circle cx="35" cy="44" r="1.6"/>',
  visualization_3d: '<path d="M32 8 54 20v24L32 56 10 44V20z"/><path d="m10 20 22 12 22-12M32 32v24"/>',
  vision: '<path d="M6 32s10-14 26-14 26 14 26 14-10 14-26 14S6 32 6 32Z"/><circle cx="32" cy="32" r="9"/><circle cx="32" cy="32" r="2.5"/>',
  voice: '<path d="M12 26v12M20 20v24M28 14v36M36 20v24M44 26v12M52 30v4"/><circle cx="32" cy="32" r="3"/>',
  automation_memory: '<circle cx="32" cy="32" r="10"/><circle cx="21" cy="21" r="7"/><circle cx="43" cy="21" r="7"/><circle cx="21" cy="43" r="7"/><circle cx="43" cy="43" r="7"/><path d="M32 22v20"/>',
};

const AGENTS = AGENT_OPTIONS.map((option, index) => ({
  key: option.value,
  label: option.label,
  number: String(index + 1).padStart(2, '0'),
  ...AGENT_META[option.value],
}));

const AGENT_KEYS = AGENTS.map((agent) => agent.key);

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function valueOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function feedbackCount(data) {
  return valueOrZero(data?.validated_feedback ?? data?.total_feedback);
}

function trainingLevel(chunks, feedback) {
  return Math.min(100, Math.round(chunks * 8 + feedback * 12));
}

function trainingLabel(percent) {
  if (percent <= 0) return 'Base vazia — pronta para treino';
  if (percent < 40) return 'Em treino inicial';
  if (percent < 80) return 'Base em progresso';
  if (percent < 100) return 'Base bem treinada';
  return 'Base completa';
}

function agentIcon(key) {
  return `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${AGENT_ICONS[key] || ''}</svg>`;
}

const heroEcg = `<svg class="agents-hero__ecg" viewBox="0 0 360 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24h36l8-1 6-12 8 24 7-18 6 7h40l8-1 6-9 8 17 6-7h72l7-1 6-12 8 24 7-18 6 7h56" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

export default function renderAgents(rootElement) {
  rootElement.innerHTML = `
    <div class="page agents-page criza-agents">
      <section class="agents-hero">
        <div class="agents-hero__content">
          <h1>Agentes Especializados do CRIZA AI</h1>
          <p class="agents-hero__subtitle">Equipa Multiagente do CRIZA AI — 12 Especialistas Prontos para Ajudar</p>
          <div class="agents-hero__status" data-system-status><span class="agents-hero__dot"></span><span data-system-status-text>● Sistema Online • 12 Especialistas Activos</span></div>
          ${heroEcg}
        </div>
        <div class="agents-hero__visual">
          <div class="criza-brand-lockup"><img class="criza-brand-lockup__img" src="/criza-logo.png" alt="Logótipo CRIZA AI" /><span class="criza-brand-lockup__name">CRIZA <span>AI</span></span></div>
          <p>ESTUDE <span>•</span> APRENDA <span>•</span> EVOLUA COM CRIZA AI</p>
        </div>
      </section>

      <section class="agents-controls" aria-label="Pesquisa e filtros de agentes">
        <label class="agents-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg>
          <input type="search" data-search placeholder="Pesquisar por agente, especialidade ou área..." aria-label="Pesquisar agentes" />
        </label>
        <div class="agents-filters" role="group" aria-label="Filtrar por categoria">
          <button class="agents-filter is-active" type="button" data-filter="all">Todos (${AGENTS.length})</button>
          <button class="agents-filter" type="button" data-filter="academic">Núcleo Académico &amp; Pesquisa</button>
          <button class="agents-filter" type="button" data-filter="medical">Especialidades Médicas</button>
          <button class="agents-filter" type="button" data-filter="multimodal">Multimodal &amp; Memória</button>
        </div>
        <button class="agents-global-train" type="button" data-train-agent="global">⚡ Treinar Base Global</button>
        <small class="agents-storage" data-global-info hidden></small>
      </section>

      <section class="agents-split" data-split>
        <div class="agents-grid" data-agent-grid></div>
        <aside class="inspector-panel card" data-inspector-panel aria-label="Painel de inspeção do agente" hidden>
          <div class="inspector-head">
            <span class="inspector-head__number" data-inspector-number>01</span>
            <div class="inspector-head__title"><h2 data-inspector-name>Tutor</h2><p data-inspector-category>Núcleo Académico &amp; Pesquisa</p></div>
            <button class="inspector-head__close" type="button" data-inspector-close aria-label="Fechar painel">×</button>
          </div>
          <div class="inspector-content" data-inspector-content></div>
        </aside>
      </section>

      <div class="training-modal" data-training-modal hidden>
        <div class="training-modal__backdrop" data-training-close></div>
        <div class="training-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="training-modal-title">
          <header class="training-modal__header">
            <span class="training-modal__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M9 3v18M12 8h4M12 12h4"/></svg></span>
            <div class="training-modal__heading">
              <small>Centro de Treinamento CRIZA</small>
              <h2 id="training-modal-title" data-modal-title>Treinar agente</h2>
            </div>
            <button class="training-modal__close" type="button" data-training-close aria-label="Fechar">×</button>
          </header>
          <div class="training-tabs">
            <button class="training-tabs__button is-active" type="button" data-training-tab="pdf">Upload de PDF Médico</button>
            <button class="training-tabs__button" type="button" data-training-tab="text">Texto / Protocolo Clínico</button>
          </div>
          <div class="training-panel" data-training-panel="pdf">
            <input type="file" accept=".pdf,application/pdf" hidden data-pdf-file />
            <div class="training-dropzone" data-dropzone role="button" tabindex="0" aria-label="Seleccionar PDF médico">
              <span class="training-dropzone__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 16V4m0 0L8 8m4-4 4 4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg></span>
              <strong>Clique para seleccionar ou arraste o PDF médico aqui</strong>
              <small>PDF • ficheiros até 40 MB</small>
            </div>
            <div class="training-file-preview" data-file-preview hidden>
              <span class="training-file-preview__icon" aria-hidden="true">▤</span>
              <span class="training-file-preview__info"><strong data-pdf-name></strong><small data-pdf-size></small></span>
              <button type="button" class="training-file-preview__clear" data-pdf-clear aria-label="Remover ficheiro">×</button>
            </div>
            <button class="button button-accent training-submit" type="button" data-pdf-submit>Enviar e indexar</button>
          </div>
          <div class="training-panel" data-training-panel="text" hidden>
            <p class="training-hint">Use fontes científicas actuais, identifique o protocolo e indique limitações ou populações especiais quando relevante.</p>
            <label>Título da fonte<input type="text" data-text-title placeholder="Ex.: Protocolo ACLS 2025" /></label>
            <label>Conteúdo médico/clínico<textarea rows="8" data-text-content placeholder="Cole aqui o conteúdo para indexar…"></textarea></label>
            <button class="button button-accent training-submit" type="button" data-text-submit>Indexar Conhecimento</button>
          </div>
          <div class="training-progress" data-training-progress hidden>
            <div class="training-progress__meta"><span data-progress-label>A preparar...</span><strong data-progress-percent>0%</strong></div>
            <div class="training-progress__track"><span data-progress-fill></span></div>
          </div>
          <div class="training-status" data-training-status hidden></div>
        </div>
      </div>
    </div>`;

  const split = rootElement.querySelector('[data-split]');
  const grid = rootElement.querySelector('[data-agent-grid]');
  const inspector = rootElement.querySelector('[data-inspector-panel]');
  const inspectorContent = rootElement.querySelector('[data-inspector-content]');
  const searchInput = rootElement.querySelector('[data-search]');
  const globalInfo = rootElement.querySelector('[data-global-info]');

  let statsByAgent = {};
  let filter = 'all';
  let searchTerm = '';
  let selectedAgentId = null;
  let inspectorOpen = false;
  let modalAgent = 'global';

  function navigate(path) {
    const router = window.criza?.router;
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  }

  function openAgent(key) {
    if (!AGENT_KEYS.includes(key)) return;
    setSelectedAgent(key);
    navigate('/assistant');
  }

  function askAgent(key, question) {
    if (!AGENT_KEYS.includes(key)) return;
    setSelectedAgent(key);
    queuePrompt(question);
    navigate('/assistant');
  }

  function setInspectorOpen(open) {
    inspectorOpen = Boolean(open);
    if (!inspectorOpen) selectedAgentId = null;
    inspector.hidden = !inspectorOpen;
    split.classList.toggle('is-inspector-closed', !inspectorOpen);
  }

  function renderGrid() {
    const visible = AGENTS.filter((agent) => {
      const matchesFilter = filter === 'all' || agent.category === filter;
      const haystack = `${agent.label} ${agent.subtitle} ${CATEGORIES[agent.category].label}`.toLowerCase();
      return matchesFilter && (!searchTerm || haystack.includes(searchTerm));
    });

    grid.innerHTML = visible.length
      ? visible.map((agent) => {
          const category = CATEGORIES[agent.category];
          const data = statsByAgent[agent.key] || {};
          return `
            <article class="holo-agent-card card cat-${agent.category}${agent.key === selectedAgentId ? ' is-selected' : ''}" style="--agent-color:${category.color}" data-agent-card="${agent.key}">
              <span class="holo-agent-card__number">${agent.number}</span>
              <div class="holo-agent-card__art">${agentIcon(agent.key)}</div>
              <h3>${escapeHtml(agent.label)}</h3>
              <p>${escapeHtml(agent.subtitle)}</p>
              <div class="holo-agent-card__metrics"><span><strong data-metric-documents="${agent.key}">${valueOrZero(data.documents)}</strong> Documentos</span><span><strong data-metric-chunks="${agent.key}">${valueOrZero(data.chunks)}</strong> Blocos</span></div>
              <div class="holo-agent-card__actions">
                <button class="holo-card-btn holo-card-btn--accent" type="button" data-open-agent="${agent.key}">▶ Abrir</button>
                <button class="holo-card-btn" type="button" data-train-agent="${agent.key}">Treinar</button>
                <button class="holo-card-btn holo-card-btn--icon" type="button" data-inspect-agent="${agent.key}" aria-label="Inspecionar ${escapeHtml(agent.label)}">👁</button>
              </div>
            </article>`;
        }).join('')
      : '<p class="agents-empty">Nenhum agente corresponde à pesquisa ou filtro seleccionado.</p>';
  }

  function renderInspector() {
    if (!selectedAgentId) return;
    const agent = AGENTS.find((item) => item.key === selectedAgentId);
    if (!agent) return;
    const category = CATEGORIES[agent.category];
    const data = statsByAgent[agent.key] || {};
    const documents = valueOrZero(data.documents);
    const chunks = valueOrZero(data.chunks);
    const feedback = feedbackCount(data);
    const percent = trainingLevel(chunks, feedback);

    rootElement.querySelector('[data-inspector-number]').textContent = agent.number;
    rootElement.querySelector('[data-inspector-name]').textContent = agent.label;
    rootElement.querySelector('[data-inspector-category]').textContent = category.label;
    rootElement.querySelector('[data-inspector-category]').style.color = category.color;

    inspectorContent.innerHTML = `
      <div class="inspector-art cat-${agent.category}" style="--agent-color:${category.color}">${agentIcon(agent.key)}</div>
      <p class="inspector-description">${escapeHtml(agent.description)}</p>
      <div class="inspector-metrics">
        <div class="inspector-metric"><span>Documentos</span><strong>${documents}</strong></div>
        <div class="inspector-metric"><span>Blocos indexados</span><strong>${chunks}</strong></div>
      </div>
      <div class="inspector-block">
        <h3>Exemplos de Perguntas</h3>
        <div class="inspector-examples">
          ${agent.examples.map((question) => `<button type="button" data-ask-example="${escapeHtml(question)}"><span>↗</span>${escapeHtml(question)}</button>`).join('')}
        </div>
      </div>
      <div class="inspector-block">
        <h3>Estado do Treinamento</h3>
        <div class="inspector-progress">
          <div class="inspector-progress__meta"><span>${escapeHtml(trainingLabel(percent))}</span><strong>${percent}%</strong></div>
          <div class="inspector-progress__track"><span style="width:${percent}%"></span></div>
        </div>
      </div>
      <div class="inspector-details" data-inspector-details hidden>
        <span><b>ID:</b> ${escapeHtml(agent.key)}</span>
        <span><b>Categoria:</b> ${escapeHtml(category.short)}</span>
        <span><b>Fonte:</b> ${escapeHtml(globalInfo.dataset.storage || 'não disponível')}</span>
      </div>
      <div class="inspector-footer">
        <button class="holo-card-btn holo-card-btn--accent" type="button" data-open-agent="${agent.key}">▶ Abrir Agente</button>
        <button class="holo-card-btn" type="button" data-train-agent="${agent.key}">Treinar Mais</button>
        <button class="holo-card-btn" type="button" data-details-toggle>Detalhes</button>
      </div>`;
  }

  function selectAgent(key) {
    if (!AGENT_KEYS.includes(key)) return;
    selectedAgentId = key;
    renderGrid();
    renderInspector();
    setInspectorOpen(true);
  }

  rootElement.querySelectorAll('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      filter = button.dataset.filter;
      rootElement.querySelectorAll('[data-filter]').forEach((item) => {
        item.classList.toggle('is-active', item === button);
      });
      renderGrid();
    });
  });

  searchInput.addEventListener('input', () => {
    searchTerm = searchInput.value.trim().toLowerCase();
    renderGrid();
  });

  grid.addEventListener('click', (event) => {
    const inspect = event.target.closest('[data-inspect-agent]');
    if (inspect) {
      selectAgent(inspect.dataset.inspectAgent);
      return;
    }
    const open = event.target.closest('[data-open-agent]');
    if (open) {
      openAgent(open.dataset.openAgent);
      return;
    }
    const card = event.target.closest('[data-agent-card]');
    if (card && !event.target.closest('button')) selectAgent(card.dataset.agentCard);
  });

  inspectorContent.addEventListener('click', (event) => {
    const example = event.target.closest('[data-ask-example]');
    if (example) {
      askAgent(selectedAgentId, example.dataset.askExample);
      return;
    }
    const open = event.target.closest('[data-open-agent]');
    if (open) {
      openAgent(open.dataset.openAgent);
      return;
    }
    if (event.target.closest('[data-details-toggle]')) {
      const details = inspectorContent.querySelector('[data-inspector-details]');
      if (details) details.hidden = !details.hidden;
    }
  });

  rootElement.querySelector('[data-inspector-close]').addEventListener('click', () => setInspectorOpen(false));

  const modal = rootElement.querySelector('[data-training-modal]');
  const modalTitle = rootElement.querySelector('[data-modal-title]');
  const status = rootElement.querySelector('[data-training-status]');
  const progress = rootElement.querySelector('[data-training-progress]');
  const progressFill = rootElement.querySelector('[data-progress-fill]');
  const progressLabel = rootElement.querySelector('[data-progress-label]');
  const progressPercent = rootElement.querySelector('[data-progress-percent]');
  const pdfInput = rootElement.querySelector('[data-pdf-file]');
  const pdfName = rootElement.querySelector('[data-pdf-name]');
  const pdfSize = rootElement.querySelector('[data-pdf-size]');
  const filePreview = rootElement.querySelector('[data-file-preview]');
  const dropzone = rootElement.querySelector('[data-dropzone]');
  const pdfClear = rootElement.querySelector('[data-pdf-clear]');
  const textTitle = rootElement.querySelector('[data-text-title]');
  const textContent = rootElement.querySelector('[data-text-content]');

  function setPdfPreview(file) {
    if (!file) {
      filePreview.hidden = true;
      pdfName.textContent = '';
      pdfSize.textContent = '';
      pdfInput.value = '';
      return;
    }
    filePreview.hidden = false;
    pdfName.textContent = file.name;
    pdfSize.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB • PDF`;
  }

  function pickPdfFile(file) {
    if (!file) return;
    if (!String(file.name || '').toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setErrorStatus('Selecione um ficheiro PDF válido.');
      return;
    }
    const transfer = new DataTransfer();
    transfer.items.add(file);
    pdfInput.files = transfer.files;
    setPdfPreview(file);
  }

  function setStatus(message, kind = 'info') {
    status.hidden = false;
    status.textContent = message;
    status.className = `training-status is-${kind}`;
  }

  function clearStatus() {
    status.hidden = true;
    status.textContent = '';
    status.className = 'training-status';
    progress.hidden = true;
    progressFill.style.width = '0%';
    progressLabel.textContent = 'A preparar...';
    progressPercent.textContent = '0%';
  }

  function setProgress(percent, label) {
    status.hidden = true;
    progress.hidden = false;
    const value = Math.max(0, Math.min(100, Math.round(percent)));
    progressFill.style.width = `${value}%`;
    progressPercent.textContent = `${value}%`;
    if (label) progressLabel.textContent = label;
  }

  function setErrorStatus(message) {
    progress.hidden = true;
    status.hidden = false;
    status.textContent = message;
    status.className = 'training-status is-error';
  }

  function setActiveTab(name) {
    rootElement.querySelectorAll('[data-training-tab]').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.trainingTab === name);
    });
    rootElement.querySelectorAll('[data-training-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.trainingPanel !== name;
    });
  }

  function openModal(agent) {
    modalAgent = agent || 'global';
    const index = AGENT_KEYS.indexOf(modalAgent);
    modalTitle.textContent = modalAgent === 'global'
      ? 'Treinar Base Global'
      : `Treinar ${AGENTS[index]?.label || modalAgent}`;
    setPdfPreview(null);
    textTitle.value = '';
    textContent.value = '';
    setActiveTab('pdf');
    clearStatus();
    modal.hidden = false;
  }

  function closeModal() {
    modal.hidden = true;
  }

  async function loadStats() {
    try {
      const stats = await getTrainingStats();
      statsByAgent = stats?.by_agent || {};
      const globalData = statsByAgent.global || {};
      const backend = stats?.storage_backend === 'postgres'
        ? 'PostgreSQL + pgvector'
        : stats?.storage_backend === 'json'
          ? 'Armazenamento local (JSON)'
          : 'Backend indisponível';
      globalInfo.dataset.storage = backend;
      globalInfo.textContent = `Base Global: ${valueOrZero(globalData.documents)} documentos • ${valueOrZero(globalData.chunks)} blocos`;
    } catch (_) {
      statsByAgent = {};
      globalInfo.dataset.storage = 'Backend indisponível';
      globalInfo.textContent = 'Base Global: 0 documentos • 0 blocos';
    }
    globalInfo.hidden = false;
    renderGrid();
    renderInspector();
  }

  async function runIngest(operation, button) {
    button.disabled = true;
    setProgress(0, 'A preparar indexação...');
    try {
      const result = await operation(({ percent, label } = {}) => setProgress(percent ?? 0, label));
      const chunks = valueOrZero(result?.chunks);
      setProgress(100, `Concluído! ${chunks} ${chunks === 1 ? 'bloco adicionado' : 'blocos adicionados'}.`);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await loadStats();
      return true;
    } catch (error) {
      setErrorStatus(error?.message || 'Não foi possível indexar o conhecimento.');
      return false;
    } finally {
      button.disabled = false;
    }
  }

  rootElement.addEventListener('click', (event) => {
    const train = event.target.closest('[data-train-agent]');
    if (train) {
      openModal(train.dataset.trainAgent);
      return;
    }
    if (event.target.closest('[data-training-close]')) closeModal();
  });

  rootElement.querySelectorAll('[data-training-tab]').forEach((tab) => {
    tab.addEventListener('click', () => setActiveTab(tab.dataset.trainingTab));
  });

  pdfInput.addEventListener('change', () => setPdfPreview(pdfInput.files?.[0]));

  dropzone.addEventListener('click', () => pdfInput.click());
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pdfInput.click();
    }
  });
  ['dragenter', 'dragover'].forEach((type) => {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((type) => {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove('is-dragover');
    });
  });
  dropzone.addEventListener('drop', (event) => pickPdfFile(event.dataTransfer?.files?.[0]));
  pdfClear.addEventListener('click', () => setPdfPreview(null));

  rootElement.querySelector('[data-pdf-submit]').addEventListener('click', async (event) => {
    const file = pdfInput.files?.[0];
    if (!file) {
      setErrorStatus('Selecione um ficheiro PDF antes de enviar.');
      return;
    }
    const done = await runIngest(
      (onProgress) => ingestPdf({ agentName: modalAgent, file, onProgress }),
      event.currentTarget,
    );
    if (done) setPdfPreview(null);
  });

  rootElement.querySelector('[data-text-submit]').addEventListener('click', async (event) => {
    const sourceTitle = textTitle.value.trim();
    const content = textContent.value.trim();
    if (!sourceTitle || !content) {
      setErrorStatus('Preencha o título da fonte e o conteúdo antes de indexar.');
      return;
    }
    const done = await runIngest(
      (onProgress) => ingestText({ agentName: modalAgent, sourceTitle, content, onProgress }),
      event.currentTarget,
    );
    if (done) textContent.value = '';
  });

  getHealth().then(() => {
    const statusText = rootElement.querySelector('[data-system-status-text]');
    if (statusText) statusText.textContent = '● Sistema Online • 12 Especialistas Activos';
    rootElement.querySelector('[data-system-status]').classList.add('is-online');
  }).catch(() => {
    const statusText = rootElement.querySelector('[data-system-status-text]');
    if (statusText) statusText.textContent = '● Sistema Offline • Agentes em modo local';
    rootElement.querySelector('[data-system-status]').classList.add('is-offline');
  });

  renderGrid();
  setInspectorOpen(false);
  loadStats();

  const pendingTraining = consumeTrainingAgent();
  if (pendingTraining && AGENT_KEYS.includes(pendingTraining)) {
    searchInput.value = '';
    searchTerm = '';
    filter = 'all';
    rootElement.querySelectorAll('[data-filter]').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.filter === 'all');
    });
    openModal(pendingTraining);
    requestAnimationFrame(() => {
      rootElement.querySelector(`[data-agent-card="${pendingTraining}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  }
}
