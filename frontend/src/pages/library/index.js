import './library.css';
import { askMultiAgent } from '../../services/multiagentApi.js';
import {
  getTrainingDocuments,
  deleteTrainingDocument,
  ingestPdf,
  ingestText,
} from '../../services/trainingApi.js';
import { AGENT_OPTIONS, setSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { queuePrompt } from '../../stores/session/handoffStore.js';
import { renderMarkdown } from '../../utils/renderMarkdown.js';

const AGENT_LABELS = Object.fromEntries(AGENT_OPTIONS.map((option) => [option.value, option.label]));
AGENT_LABELS.global = 'Base Global';

const FILTERS = [
  { key: 'all', label: 'Todos', icon: 'all' },
  { key: 'global', label: 'Base Global', icon: 'globe' },
  { key: 'tutor', label: AGENT_LABELS.tutor, icon: 'book' },
  { key: 'research', label: AGENT_LABELS.research, icon: 'flask' },
  { key: 'anatomy', label: AGENT_LABELS.anatomy, icon: 'heart' },
  { key: 'pharmacology', label: AGENT_LABELS.pharmacology, icon: 'pill' },
  { key: 'pathology', label: AGENT_LABELS.pathology, icon: 'cells' },
  { key: 'obstetrics', label: AGENT_LABELS.obstetrics, icon: 'mother' },
  { key: 'clinical_skills', label: AGENT_LABELS.clinical_skills, icon: 'stethoscope' },
];

const ICONS = {
  all: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18"/>',
  book: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v18H7.5A2.5 2.5 0 0 1 5 18.5z"/><path d="M9 3v18"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M8 15h8"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.3A4 4 0 0 1 12 7a4 4 0 0 1 7 3.7C19 15.6 12 20 12 20z"/>',
  pill: '<rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-35 12 12)"/><path d="M9 6.5 17.5 15"/>',
  cells: '<circle cx="9" cy="9" r="4"/><circle cx="16" cy="15" r="4.5"/><circle cx="7" cy="17" r="2.5"/>',
  mother: '<circle cx="12" cy="7" r="3.5"/><path d="M8 21v-4a4 4 0 0 1 8 0v4"/><circle cx="17.5" cy="13" r="2"/><path d="M17 21v-2.5"/>',
  stethoscope: '<path d="M6 4v6a4 4 0 0 0 8 0V4"/><path d="M10 14v2a4 4 0 0 0 8 0v-2"/><circle cx="18" cy="12" r="2"/>',
};

const ATOM_ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><ellipse cx="24" cy="24" rx="19" ry="7.5"/><ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(60 24 24)"/><ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(120 24 24)"/><circle cx="24" cy="24" r="2.6" fill="currentColor" stroke="none"/></svg>`;

const LIBRARY_ART = `<svg viewBox="0 0 260 130" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
  <defs>
    <radialGradient id="lib-art-bg" cx="50%" cy="35%" r="72%"><stop offset="0" stop-color="#123a4a"/><stop offset="1" stop-color="#071019"/></radialGradient>
    <linearGradient id="lib-art-book-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset="0.55" stop-color="#14b8a6"/><stop offset="1" stop-color="#0f766e"/></linearGradient>
    <linearGradient id="lib-art-book-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#93c5fd"/><stop offset="0.55" stop-color="#3b82f6"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient>
    <linearGradient id="lib-art-book-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fcd34d"/><stop offset="0.55" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></linearGradient>
    <radialGradient id="lib-art-glow"><stop offset="0" stop-color="#5eead4" stop-opacity=".45"/><stop offset="1" stop-color="#5eead4" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="260" height="130" rx="16" fill="url(#lib-art-bg)"/>
  <circle cx="130" cy="66" r="62" fill="url(#lib-art-glow)"/>
  <ellipse cx="130" cy="112" rx="74" ry="10" fill="#020617" opacity=".55"/>
  <g transform="translate(130 64)">
    <g transform="rotate(-8)"><rect x="-56" y="-8" width="112" height="17" rx="4" fill="url(#lib-art-book-a)"/><rect x="-56" y="-8" width="112" height="5" rx="2.5" fill="#ffffff" opacity=".28"/></g>
    <g transform="translate(0 14) rotate(5)"><rect x="-50" y="-8" width="100" height="17" rx="4" fill="url(#lib-art-book-b)"/><rect x="-50" y="-8" width="100" height="5" rx="2.5" fill="#ffffff" opacity=".25"/></g>
    <g transform="translate(0 28) rotate(-3)"><rect x="-42" y="-8" width="84" height="17" rx="4" fill="url(#lib-art-book-c)"/><rect x="-42" y="-8" width="84" height="5" rx="2.5" fill="#ffffff" opacity=".25"/></g>
  </g>
  <g fill="#a5f3fc" opacity=".6"><circle cx="40" cy="30" r="1.6"/><circle cx="220" cy="40" r="1.3"/><circle cx="204" cy="100" r="1.5"/></g>
</svg>`;

const RESEARCH_ART = `<svg viewBox="0 0 260 130" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
  <defs>
    <radialGradient id="res-art-bg" cx="50%" cy="32%" r="72%"><stop offset="0" stop-color="#103b4a"/><stop offset="1" stop-color="#060f19"/></radialGradient>
    <radialGradient id="res-art-orb" cx="34%" cy="24%" r="76%"><stop offset="0" stop-color="#ecfeff"/><stop offset="0.4" stop-color="#22d3ee"/><stop offset="1" stop-color="#0e7490"/></radialGradient>
    <linearGradient id="res-art-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0f2fe" stop-opacity=".85"/><stop offset="1" stop-color="#38bdf8" stop-opacity=".25"/></linearGradient>
    <radialGradient id="res-art-glow"><stop offset="0" stop-color="#67e8f9" stop-opacity=".45"/><stop offset="1" stop-color="#67e8f9" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="260" height="130" rx="16" fill="url(#res-art-bg)"/>
  <circle cx="132" cy="60" r="54" fill="url(#res-art-glow)"/>
  <ellipse cx="132" cy="112" rx="68" ry="9" fill="#020617" opacity=".55"/>
  <g transform="translate(126 58)">
    <rect x="-50" y="-22" width="82" height="56" rx="8" fill="#0b1b2b" stroke="rgba(94,234,212,.35)"/>
    <path d="M-38 -8h58M-38 4h44M-38 16h50" stroke="#5eead4" stroke-width="2.5" opacity=".6" stroke-linecap="round"/>
    <circle cx="22" cy="10" r="26" fill="url(#res-art-orb)" opacity=".92"/>
    <circle cx="12" cy="0" r="7" fill="#fff" opacity=".35"/>
    <path d="M40 28 58 46" stroke="url(#res-art-glass)" stroke-width="8" stroke-linecap="round"/>
  </g>
  <g fill="#67e8f9" opacity=".55"><circle cx="42" cy="32" r="1.5"/><circle cx="214" cy="36" r="1.6"/><circle cx="222" cy="92" r="1.2"/></g>
</svg>`;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function filterIcon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.all}</svg>`;
}

function agentLabel(agent) {
  return AGENT_LABELS[agent] || agent || 'Base Global';
}

function docKey(doc) {
  return `${doc?.agent_name || 'global'}::${doc?.source_title || ''}`;
}

function formatDate(value) {
  if (!value) return 'Data desconhecida';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' });
}

function navigate(path) {
  const router = window.criza?.router;
  if (router && typeof router.navigate === 'function') router.navigate(path);
  else window.location.href = path;
}

function localSummary(doc) {
  const points = (doc.chunks || [])
    .slice(0, 3)
    .map((chunk, index) => `- **Trecho ${index + 1}:** ${String(chunk).slice(0, 180)}`)
    .join('\n');
  return `## Resumo Executivo — ${doc.source_title}

**Agente de origem:** ${agentLabel(doc.agent_name)}

### Síntese
${doc.preview || 'Documento indexado sem pré-visualização disponível.'}

### Pontos-chave
${points || '- Sem blocos suficientes para síntese.'}

> Resumo gerado localmente (IA offline) a partir dos blocos indexados na base de conhecimento.`;
}

function agentOptionsMarkup() {
  return `<option value="global">Base Global</option>${AGENT_OPTIONS
    .map((option) => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`)
    .join('')}`;
}

export default function renderLibrary(rootElement) {
  let documents = [];
  let filter = 'all';
  let sortMode = 'recent';
  let searchTerm = '';
  let selectedKey = null;
  let readerMode = 'view';
  let summaryState = { loading: false, text: '', offline: false };
  let questionState = { items: [] };
  let addTab = 'pdf';
  let uploading = false;

  rootElement.innerHTML = `<div class="page library-page criza-library">
    <header class="library-hero">
      <svg class="library-hero__ecg" viewBox="0 0 420 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24h48l8-2 6-12 8 24 7-17 6 7h52l8-2 6-10 8 22 7-11 6 5h72l8-2 6-13 8 25 7-17 6 7h50" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>
      <div class="library-hero__content">
        <p class="library-hero__eyebrow">● Repositório Científico • Base de Conhecimento Médica</p>
        <h1>Biblioteca Médica &amp; Investigação</h1>
        <p class="library-subtitle">Acesso rápido a diretrizes clínicas, artigos científicos e estudo guiado pelos seus documentos.</p>
        <div class="library-hero__actions">
          <form class="library-searchbar" data-search-form>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg>
            <input type="search" data-search placeholder="Pesquisar documentos, tópicos ou fazer uma consulta científica..." aria-label="Pesquisar documentos" />
          </form>
          <button type="button" class="library-add" data-open-add>+ Adicionar Documento / PDF</button>
        </div>
      </div>
      <div class="library-hero__visual">
        <div class="criza-brand-lockup"><img class="criza-brand-lockup__img" src="/criza-logo.png" alt="Logótipo CRIZA AI" /><span class="criza-brand-lockup__name">CRIZA <span>AI</span></span></div>
        <p>ESTUDE <span>•</span> APRENDA <span>•</span> EVOLUA COM CRIZA</p>
      </div>
    </header>

    <div class="library-filters" data-filters role="group" aria-label="Filtrar por especialidade"></div>

    <section class="library-split" data-split>
      <div class="library-list-panel card">
        <header class="library-list-head">
          <h2 data-doc-count>Documentos Indexados (0)</h2>
          <label class="library-sort">Ordenar
            <select data-sort>
              <option value="recent">Mais Recentes</option>
              <option value="chunks">Mais Blocos</option>
            </select>
          </label>
        </header>
        <div class="library-doc-list" data-doc-list></div>
      </div>
      <aside class="library-reader card" data-reader aria-label="Painel de leitura do documento"></aside>
    </section>

    <section class="library-banner">
      <span class="library-banner__icon">${ATOM_ICON}</span>
      <div class="library-banner__text">
        <h2>Investigação Científica Inteligente</h2>
        <p>Faça uma revisão bibliográfica, resuma artigos ou explore descobertas recentes com a Investigação Científica</p>
      </div>
      <button type="button" class="library-banner__cta" data-consult-research>Consultar a Investigação Científica →</button>
    </section>

    <div class="library-modal" data-add-modal hidden>
      <div class="library-modal__backdrop" data-close-add></div>
      <div class="library-modal__dialog card" role="dialog" aria-modal="true" aria-labelledby="library-modal-title">
        <header class="library-modal__head">
          <div>
            <span class="library-modal__eyebrow">Base de Conhecimento</span>
            <h2 id="library-modal-title">Adicionar Documento / PDF</h2>
          </div>
          <button type="button" class="library-modal__close" data-close-add aria-label="Fechar">×</button>
        </header>
        <div class="library-modal__tabs">
          <button type="button" class="is-active" data-modal-tab="pdf">Upload PDF</button>
          <button type="button" data-modal-tab="text">Texto Clínico</button>
        </div>
        <div class="library-modal__panel" data-panel="pdf">
          <input type="file" accept=".pdf,application/pdf" hidden data-pdf-file />
          <div class="library-dropzone" data-dropzone role="button" tabindex="0" aria-label="Selecionar PDF médico">
            <span class="library-dropzone__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L8 8m4-4 4 4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg></span>
            <strong>Clique para seleccionar ou arraste o PDF médico aqui</strong>
            <small>PDF • ficheiros até 40 MB</small>
          </div>
          <div class="library-file-preview" data-file-preview hidden>
            <span class="library-file-preview__icon">▤</span>
            <span class="library-file-preview__info"><strong data-file-name></strong><small data-file-size></small></span>
            <button type="button" data-clear-file aria-label="Remover ficheiro">×</button>
          </div>
          <label class="library-field"><span>Título (opcional)</span><input type="text" data-pdf-title placeholder="Ex.: Diretrizes de Insuficiência Cardíaca" /></label>
          <label class="library-field"><span>Agente de destino</span><select data-pdf-agent>${agentOptionsMarkup()}</select></label>
          <button type="button" class="library-submit" data-pdf-submit>Enviar e Indexar</button>
        </div>
        <div class="library-modal__panel" data-panel="text" hidden>
          <label class="library-field"><span>Título da fonte</span><input type="text" data-text-title placeholder="Ex.: Protocolo de Sepse" /></label>
          <label class="library-field"><span>Agente de destino</span><select data-text-agent>${agentOptionsMarkup()}</select></label>
          <label class="library-field"><span>Conteúdo clínico</span><textarea rows="8" data-text-content placeholder="Cole aqui o texto médico para indexar…"></textarea></label>
          <button type="button" class="library-submit" data-text-submit>Indexar Texto</button>
        </div>
        <div class="library-progress" data-progress hidden>
          <div class="library-progress__meta"><span data-progress-label>A preparar...</span><strong data-progress-percent>0%</strong></div>
          <div class="library-progress__track"><span data-progress-fill></span></div>
        </div>
        <p class="library-modal__status" data-add-status></p>
      </div>
    </div>
  </div>`;

  const filtersEl = rootElement.querySelector('[data-filters]');
  const listEl = rootElement.querySelector('[data-doc-list]');
  const countEl = rootElement.querySelector('[data-doc-count]');
  const readerEl = rootElement.querySelector('[data-reader]');
  const modal = rootElement.querySelector('[data-add-modal]');
  const dropzone = rootElement.querySelector('[data-dropzone]');
  const filePreview = rootElement.querySelector('[data-file-preview]');
  const fileName = rootElement.querySelector('[data-file-name]');
  const fileSize = rootElement.querySelector('[data-file-size]');

  function setPdfPreview(file) {
    const input = modal.querySelector('[data-pdf-file]');
    if (!file) {
      filePreview.hidden = true;
      fileName.textContent = '';
      fileSize.textContent = '';
      if (input) input.value = '';
      return;
    }
    filePreview.hidden = false;
    fileName.textContent = file.name;
    fileSize.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB • PDF`;
  }

  function pickPdfFile(file) {
    if (!file) return;
    if (!String(file.name || '').toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setAddStatus('Selecione um ficheiro PDF válido.', 'error');
      return;
    }
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const input = modal.querySelector('[data-pdf-file]');
    if (input) input.files = transfer.files;
    setPdfPreview(file);
  }

  function selectedDoc() {
    return documents.find((doc) => docKey(doc) === selectedKey) || null;
  }

  function filteredDocuments() {
    const term = searchTerm.trim().toLowerCase();
    return documents
      .filter((doc) => {
        if (filter !== 'all' && doc.agent_name !== filter) return false;
        if (!term) return true;
        const haystack = `${doc.source_title} ${doc.preview || ''} ${agentLabel(doc.agent_name)}`.toLowerCase();
        return haystack.includes(term);
      })
      .sort((a, b) => {
        if (sortMode === 'chunks') return (b.chunk_count || 0) - (a.chunk_count || 0);
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      });
  }

  function renderFilters() {
    filtersEl.innerHTML = FILTERS.map((item) => {
      const count = item.key === 'all'
        ? documents.length
        : documents.filter((doc) => doc.agent_name === item.key).length;
      return `<button type="button" class="library-filter${filter === item.key ? ' is-active' : ''}" data-filter="${item.key}" aria-pressed="${filter === item.key}">
        ${filterIcon(item.icon)}<span>${escapeHtml(item.label)}</span><small>${count}</small>
      </button>`;
    }).join('');
  }

  function renderList() {
    const visible = filteredDocuments();
    countEl.textContent = `Documentos Indexados (${visible.length})`;

    if (!documents.length) {
      listEl.innerHTML = `<div class="library-empty library-empty--illustrated">
        <div class="library-empty__art">${LIBRARY_ART}</div>
        <h3>Nenhum documento indexado ainda</h3>
        <p>Carregue um PDF clínico ou cole um protocolo para começar a construir a sua base de conhecimento.</p>
        <button type="button" class="library-empty__cta" data-open-add>+ Adicionar Primeiro Documento</button>
      </div>`;
      return;
    }
    if (!visible.length) {
      listEl.innerHTML = `<div class="library-empty library-empty--illustrated">
        <div class="library-empty__art">${RESEARCH_ART}</div>
        <h3>Nenhum documento corresponde a esta pesquisa</h3>
        <p>Ajuste os filtros ou peça uma revisão bibliográfica à Investigação Científica.</p>
        <button type="button" class="library-empty__cta" data-search-research>Consultar a Investigação Científica</button>
      </div>`;
      return;
    }

    listEl.innerHTML = visible.map((doc) => {
      const key = docKey(doc);
      const isPdf = /\.pdf$/i.test(doc.source_title || '');
      return `<button type="button" class="library-doc${key === selectedKey ? ' is-selected' : ''}" data-doc-key="${escapeHtml(key)}">
        <span class="library-doc__icon library-doc__icon--${isPdf ? 'pdf' : 'doc'}">${isPdf ? 'PDF' : 'DOC'}</span>
        <span class="library-doc__body">
          <span class="library-doc__title">${escapeHtml(doc.source_title || 'Sem título')}</span>
          <span class="library-doc__meta">Agente: ${escapeHtml(agentLabel(doc.agent_name))} • ${Number(doc.chunk_count) || 0} blocos</span>
          <span class="library-doc__date">${escapeHtml(formatDate(doc.created_at))}</span>
        </span>
        <span class="library-doc__side">
          <span class="library-doc__badge">Atualizado</span>
          <span class="library-doc__arrow">›</span>
        </span>
      </button>`;
    }).join('');
  }

  function readerEmpty() {
    return `<div class="library-reader__empty">
      <div class="library-reader__empty-art">${RESEARCH_ART}</div>
      <h2>Seleccione um documento para explorar</h2>
      <p>Os seus documentos indexados tornam-se uma base de estudo consultável a qualquer momento.</p>
      <div class="library-guide">
        <span><b>01</b> Escolha um documento da lista à esquerda</span>
        <span><b>02</b> Gere um resumo com a Investigação Científica</span>
        <span><b>03</b> Faça perguntas sobre os trechos indexados</span>
      </div>
      <button type="button" class="library-submit" data-consult-research>Revisão Bibliográfica →</button>
    </div>`;
  }

  function viewBody(doc) {
    const chunks = Array.isArray(doc.chunks) ? doc.chunks : [];
    const shown = chunks.slice(0, 6);
    return `<div class="library-cover">
        <span class="library-cover__icon library-doc__icon--${/\.pdf$/i.test(doc.source_title || '') ? 'pdf' : 'doc'}">${/\.pdf$/i.test(doc.source_title || '') ? 'PDF' : 'DOC'}</span>
        <h2>${escapeHtml(doc.source_title || 'Sem título')}</h2>
        <div class="library-cover__meta">
          <span><strong>Agente</strong>${escapeHtml(agentLabel(doc.agent_name))}</span>
          <span><strong>Blocos</strong>${Number(doc.chunk_count) || 0}</span>
          <span><strong>Data</strong>${escapeHtml(formatDate(doc.created_at))}</span>
        </div>
      </div>
      <div class="library-excerpts">
        <div class="library-excerpts__head"><h3>Trechos indexados</h3><span>${shown.length} de ${chunks.length}</span></div>
        ${shown.length
          ? shown.map((chunk, index) => `<article class="library-excerpt">
              <span class="library-excerpt__index">Trecho ${String(index + 1).padStart(2, '0')}</span>
              <p>${escapeHtml(chunk)}</p>
            </article>`).join('')
          : '<p class="library-excerpts__empty">Sem blocos de conteúdo disponíveis.</p>'}
      </div>`;
  }

  function summaryBody() {
    if (summaryState.loading) {
      return `<div class="library-thinking"><span class="library-thinking__dot"></span><p>A sintetizar o documento com a Investigação Científica…</p></div>`;
    }
    if (summaryState.text) {
      return `<div class="library-markdown">${renderMarkdown(summaryState.text)}</div>
        <p class="library-source-note">${summaryState.offline ? 'Resumo local (IA offline)' : 'Resumo gerado pela Investigação Científica'}</p>`;
    }
    return `<div class="library-reader__cta">
      <p>Gere um resumo executivo com mensagens-chave, evidência e aplicação clínica.</p>
      <button type="button" class="library-submit" data-generate-summary>Resumir com Investigação Científica</button>
    </div>`;
  }

  function questionsBody() {
    const items = questionState.items;
    return `<div class="library-questions">
      <form class="library-question-form" data-question-form>
        <input type="text" data-question-input placeholder="Pergunte algo sobre este documento…" aria-label="Pergunta sobre o documento" />
        <button type="submit" class="library-submit">Perguntar</button>
      </form>
      <div class="library-answers">
        ${items.length
          ? items.map((item) => `<article class="library-answer">
              <p class="library-answer__q">${escapeHtml(item.q)}</p>
              ${item.loading
                ? '<p class="library-answer__loading">A Investigação Científica está a analisar…</p>'
                : `<div class="library-markdown library-markdown--compact">${renderMarkdown(item.a)}</div>`}
            </article>`).join('')
          : '<p class="library-questions__hint">Coloque uma pergunta específica sobre o conteúdo deste documento. As respostas usam os trechos indexados como base.</p>'}
      </div>
    </div>`;
  }

  function renderReader() {
    const doc = selectedDoc();
    if (!doc) {
      readerEl.innerHTML = readerEmpty();
      return;
    }
    const body = readerMode === 'summary'
      ? summaryBody()
      : readerMode === 'questions'
        ? questionsBody()
        : viewBody(doc);

    readerEl.innerHTML = `<header class="library-reader__head">
        <div>
          <span class="library-reader__eyebrow">${escapeHtml(agentLabel(doc.agent_name))}</span>
          <h2>${escapeHtml(doc.source_title || 'Sem título')}</h2>
        </div>
        <button type="button" class="library-reader__close" data-close-reader aria-label="Fechar painel">×</button>
      </header>
      <div class="library-reader__modes" role="tablist">
        <button type="button" class="${readerMode === 'view' ? 'is-active' : ''}" data-reader-mode="view">Visualização</button>
        <button type="button" class="${readerMode === 'summary' ? 'is-active' : ''}" data-reader-mode="summary">Resumo IA</button>
        <button type="button" class="${readerMode === 'questions' ? 'is-active' : ''}" data-reader-mode="questions">Perguntas sobre este Doc.</button>
      </div>
      <div class="library-reader__body">${body}</div>
      <footer class="library-reader__foot">
        <button type="button" class="library-action library-action--primary" data-summarize>Resumir com Investigação Científica</button>
        <button type="button" class="library-action library-action--dark" data-ask-doc>Fazer Perguntas</button>
        <button type="button" class="library-action library-action--danger" data-remove-doc>Remover</button>
      </footer>`;
  }

  function renderAll() {
    renderFilters();
    renderList();
    renderReader();
  }

  function selectDocument(key) {
    selectedKey = key;
    readerMode = 'view';
    summaryState = { loading: false, text: '', offline: false };
    questionState = { items: [] };
    renderList();
    renderReader();
  }

  async function loadDocuments(preferredKey = null) {
    try {
      const data = await getTrainingDocuments();
      documents = Array.isArray(data?.documents) ? data.documents : [];
      if (preferredKey && documents.some((doc) => docKey(doc) === preferredKey)) {
        selectedKey = preferredKey;
      }
      if (!selectedKey || !documents.some((doc) => docKey(doc) === selectedKey)) {
        selectedKey = documents.length ? docKey(documents[0]) : null;
        summaryState = { loading: false, text: '', offline: false };
        questionState = { items: [] };
      }
      renderAll();
    } catch (error) {
      documents = [];
      selectedKey = null;
      renderFilters();
      countEl.textContent = 'Documentos Indexados (0)';
      listEl.innerHTML = `<div class="library-empty library-empty--illustrated">
        <div class="library-empty__art">${LIBRARY_ART}</div>
        <h3>Não foi possível carregar a biblioteca</h3>
        <p>${escapeHtml(error.message || 'Tente novamente em instantes.')}</p>
        <button type="button" class="library-empty__cta" data-retry>Voltar a tentar</button>
      </div>`;
      renderReader();
    }
  }

  function setAddStatus(message, type = '') {
    const status = modal.querySelector('[data-add-status]');
    if (!status) return;
    status.textContent = message || '';
    status.className = `library-modal__status${type ? ` is-${type}` : ''}`;
  }

  function setProgress(percent, label) {
    const box = modal.querySelector('[data-progress]');
    const fill = modal.querySelector('[data-progress-fill]');
    const percentEl = modal.querySelector('[data-progress-percent]');
    const labelEl = modal.querySelector('[data-progress-label]');
    const value = Number.isFinite(Number(percent)) ? Math.min(100, Math.max(0, Math.round(Number(percent)))) : 0;
    if (box) box.hidden = false;
    if (fill) fill.style.width = `${value}%`;
    if (percentEl) percentEl.textContent = `${value}%`;
    if (labelEl && label) labelEl.textContent = label;
  }

  function setUploading(value) {
    uploading = value;
    modal.querySelectorAll('[data-pdf-submit], [data-text-submit]').forEach((button) => {
      button.disabled = value;
    });
  }

  function switchAddTab(tab) {
    addTab = tab;
    modal.querySelectorAll('[data-modal-tab]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.modalTab === tab);
    });
    modal.querySelectorAll('[data-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== tab;
    });
  }

  function openAddModal() {
    modal.hidden = false;
    switchAddTab('pdf');
    setAddStatus('');
    modal.querySelectorAll('[data-pdf-title], [data-text-title], [data-text-content]').forEach((field) => {
      field.value = '';
    });
    setPdfPreview(null);
    setProgress(0, 'A preparar...');
    const progressBox = modal.querySelector('[data-progress]');
    if (progressBox) progressBox.hidden = true;
  }

  function closeAddModal() {
    if (uploading) return;
    modal.hidden = true;
  }

  async function submitPdf() {
    if (uploading) return;
    const file = modal.querySelector('[data-pdf-file]')?.files?.[0];
    if (!file) {
      setAddStatus('Selecione um ficheiro PDF válido.', 'error');
      return;
    }
    const agent = modal.querySelector('[data-pdf-agent]')?.value || 'global';
    const title = modal.querySelector('[data-pdf-title]')?.value.trim() || '';
    setUploading(true);
    setAddStatus('');
    setProgress(0, 'A enviar PDF...');
    try {
      const result = await ingestPdf({
        agentName: agent,
        file,
        sourceTitle: title,
        onProgress: ({ percent, label }) => setProgress(percent, label),
      });
      setProgress(100, 'Concluído!');
      setAddStatus(`Documento indexado: ${result.chunks} blocos em ${agentLabel(result.agent_name)}.`, 'success');
      await loadDocuments(docKey({ source_title: result.source_title, agent_name: result.agent_name }));
      setPdfPreview(null);
      setTimeout(() => {
        uploading = false;
        closeAddModal();
      }, 900);
    } catch (error) {
      setUploading(false);
      setAddStatus(error.message || 'Falha ao indexar o PDF.', 'error');
    }
  }

  async function submitText() {
    if (uploading) return;
    const title = modal.querySelector('[data-text-title]')?.value.trim() || '';
    const content = modal.querySelector('[data-text-content]')?.value.trim() || '';
    const agent = modal.querySelector('[data-text-agent]')?.value || 'global';
    if (!title) {
      setAddStatus('Indique o título da fonte.', 'error');
      return;
    }
    if (!content) {
      setAddStatus('Cole o conteúdo clínico a indexar.', 'error');
      return;
    }
    setUploading(true);
    setAddStatus('');
    setProgress(8, 'A preparar o texto...');
    try {
      const result = await ingestText({
        agentName: agent,
        sourceTitle: title,
        content,
        onProgress: ({ percent, label }) => setProgress(percent, label),
      });
      setProgress(100, 'Concluído!');
      setAddStatus(`Conhecimento indexado: ${result.chunks} blocos em ${agentLabel(result.agent_name)}.`, 'success');
      await loadDocuments(docKey({ source_title: result.source_title, agent_name: result.agent_name }));
      setTimeout(() => {
        uploading = false;
        closeAddModal();
      }, 900);
    } catch (error) {
      setUploading(false);
      setAddStatus(error.message || 'Falha ao indexar o texto.', 'error');
    }
  }

  async function generateSummary(doc) {
    if (summaryState.loading) return;
    const key = docKey(doc);
    summaryState = { loading: true, text: '', offline: false };
    renderReader();
    const excerpts = (doc.chunks || []).slice(0, 4).map((chunk, index) => `[${index + 1}] ${chunk}`).join('\n\n');
    let text = '';
    let offline = false;
    try {
      const result = await askMultiAgent({
        query: `És o especialista em Investigação Científica do CRIZA AI. Gera um resumo executivo científico do documento "${doc.source_title}" (agente ${agentLabel(doc.agent_name)}).
Estrutura em Markdown: ## Resumo Executivo, ### Mensagens-chave (3 a 5), ### Evidência e limitações, ### Aplicação clínica.
Sê rigoroso, conciso e em Português de Portugal.

Trechos indexados:
${excerpts || doc.preview || 'Sem trechos disponíveis.'}`,
        sessionId: 'criza-library',
        targetAgent: 'research',
        timeoutMs: 120000,
      });
      text = String(result?.response || '').trim();
    } catch (_) {
      offline = true;
    }
    if (!text) {
      text = localSummary(doc);
      offline = true;
    }
    if (selectedKey !== key) return;
    summaryState = { loading: false, text, offline };
    renderReader();
  }

  async function askAboutDocument(doc, question) {
    const key = docKey(doc);
    const item = { q: question, a: '', loading: true };
    questionState.items.push(item);
    renderReader();
    const excerpts = (doc.chunks || []).slice(0, 3).map((chunk, index) => `[${index + 1}] ${chunk}`).join('\n\n');
    try {
      const result = await askMultiAgent({
        query: `Responde em Português de Portugal, com base no documento "${doc.source_title}".
Pergunta: ${question}

Trechos indexados:
${excerpts || doc.preview || 'Sem trechos disponíveis.'}`,
        sessionId: 'criza-library',
        targetAgent: 'research',
        timeoutMs: 120000,
      });
      item.a = String(result?.response || '').trim() || 'Sem resposta da Investigação Científica.';
      item.loading = false;
    } catch (_) {
      item.a = 'Não foi possível contactar a Investigação Científica. Confirme que o backend FastAPI e o Ollama estão activos.';
      item.loading = false;
    }
    if (selectedKey === key) renderReader();
  }

  function openAssistantWithDocument(doc) {
    const excerpts = (doc.chunks || []).slice(0, 3).map((chunk, index) => `[${index + 1}] ${chunk}`).join('\n\n');
    setSelectedAgent('research');
    queuePrompt(`Com base no documento "${doc.source_title}" (agente ${agentLabel(doc.agent_name)}), faz uma revisão científica: mensagens principais, evidência e aplicação clínica.\n\nTrechos indexados:\n${excerpts || doc.preview || 'Sem trechos disponíveis.'}`);
    navigate('/assistant');
  }

  function consultResearch(question = '') {
    setSelectedAgent('research');
    if (question) queuePrompt(question);
    navigate('/assistant');
  }

  async function removeDocument(doc) {
    const confirmed = window.confirm(`Remover "${doc.source_title}" da biblioteca? Esta acção elimina todos os blocos indexados.`);
    if (!confirmed) return;
    try {
      await deleteTrainingDocument(doc.source_title, doc.agent_name);
      if (selectedKey === docKey(doc)) {
        selectedKey = null;
        summaryState = { loading: false, text: '', offline: false };
        questionState = { items: [] };
      }
      await loadDocuments();
    } catch (error) {
      window.alert(error.message || 'Não foi possível remover o documento.');
    }
  }

  rootElement.addEventListener('click', (event) => {
    const target = event.target.closest('[data-open-add], [data-close-add], [data-clear-file], [data-modal-tab], [data-pdf-submit], [data-text-submit], [data-filter], [data-doc-key], [data-close-reader], [data-reader-mode], [data-generate-summary], [data-summarize], [data-ask-doc], [data-remove-doc], [data-consult-research], [data-search-research], [data-retry]');
    if (!target) return;

    if (target.hasAttribute('data-open-add')) {
      openAddModal();
      return;
    }
    if (target.hasAttribute('data-close-add')) {
      closeAddModal();
      return;
    }
    if (target.hasAttribute('data-clear-file')) {
      setPdfPreview(null);
      return;
    }
    if (target.dataset.modalTab) {
      switchAddTab(target.dataset.modalTab);
      return;
    }
    if (target.hasAttribute('data-pdf-submit')) {
      submitPdf();
      return;
    }
    if (target.hasAttribute('data-text-submit')) {
      submitText();
      return;
    }
    if (target.dataset.filter) {
      filter = target.dataset.filter;
      renderFilters();
      renderList();
      return;
    }
    if (target.dataset.docKey) {
      selectDocument(target.dataset.docKey);
      return;
    }
    if (target.hasAttribute('data-close-reader')) {
      selectedKey = null;
      renderList();
      renderReader();
      return;
    }
    if (target.dataset.readerMode) {
      readerMode = target.dataset.readerMode;
      renderReader();
      const doc = selectedDoc();
      if (readerMode === 'summary' && doc && !summaryState.text && !summaryState.loading) {
        generateSummary(doc);
      }
      return;
    }
    if (target.hasAttribute('data-generate-summary') || target.hasAttribute('data-summarize')) {
      const doc = selectedDoc();
      if (!doc) return;
      readerMode = 'summary';
      renderReader();
      if (!summaryState.text) generateSummary(doc);
      return;
    }
    if (target.hasAttribute('data-ask-doc')) {
      const doc = selectedDoc();
      if (doc) openAssistantWithDocument(doc);
      return;
    }
    if (target.hasAttribute('data-remove-doc')) {
      const doc = selectedDoc();
      if (doc) removeDocument(doc);
      return;
    }
    if (target.hasAttribute('data-consult-research')) {
      consultResearch();
      return;
    }
    if (target.hasAttribute('data-search-research')) {
      consultResearch(`Faz uma revisão bibliográfica sobre "${searchTerm.trim() || 'um tema médico relevante'}".`);
      return;
    }
    if (target.hasAttribute('data-retry')) {
      loadDocuments();
    }
  });

  rootElement.addEventListener('change', (event) => {
    if (event.target.matches('[data-sort]')) {
      sortMode = event.target.value;
      renderList();
    }
  });

  rootElement.addEventListener('input', (event) => {
    if (event.target.matches('[data-search]')) {
      searchTerm = event.target.value;
      renderList();
    }
  });

  dropzone.addEventListener('click', () => modal.querySelector('[data-pdf-file]')?.click());
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      modal.querySelector('[data-pdf-file]')?.click();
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
  modal.querySelector('[data-pdf-file]').addEventListener('change', (event) => setPdfPreview(event.target.files?.[0]));

  rootElement.addEventListener('submit', (event) => {
    if (event.target.matches('[data-search-form]')) {
      event.preventDefault();
      renderList();
      if (searchTerm.trim()) consultResearch(`Faz uma revisão bibliográfica sobre "${searchTerm.trim()}".`);
      return;
    }
    if (event.target.matches('[data-question-form]')) {
      event.preventDefault();
      const doc = selectedDoc();
      const input = event.target.querySelector('[data-question-input]');
      const question = String(input?.value || '').trim();
      if (!doc || !question) return;
      if (input) input.value = '';
      askAboutDocument(doc, question);
    }
  });

  loadDocuments();
}
