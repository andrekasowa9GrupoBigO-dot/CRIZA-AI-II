import { apiRequest } from '../../services/api/apiClient.js';

const QUICK_PROMPTS = [
  'O que posso fazer nesta página?',
  'Por onde devo começar a utilizar o CRIZA?',
  'Qual é a diferença entre o CRIZA Guide e o Assistente?',
];

const PAGE_NAMES = {
  '/': 'Início', '/dashboard': 'Início', '/assistant': 'Assistente',
  '/agents': 'Agentes', '/laboratory': 'Laboratório 3D',
  '/clinical-cases': 'Casos Clínicos', '/academy': 'Academia',
  '/library': 'Biblioteca', '/progress': 'Meu Progresso',
  '/settings': 'Definições', '/profile': 'Perfil', '/about': 'Sobre o CRIZA',
};

function renderInline(container, text) {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) container.append(document.createTextNode(text.slice(cursor, match.index)));
    const token = match[0];
    let node;
    if (token.startsWith('**') || token.startsWith('__')) {
      node = document.createElement('strong');
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith('`')) {
      node = document.createElement('code');
      node.textContent = token.slice(1, -1);
    } else if (token.startsWith('*') || token.startsWith('_')) {
      node = document.createElement('em');
      node.textContent = token.slice(1, -1);
    } else {
      const link = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      node = document.createElement('a');
      node.textContent = link[1];
      node.href = link[2];
      node.target = '_blank';
      node.rel = 'noopener noreferrer';
    }
    container.append(node);
    cursor = match.index + token.length;
  }
  if (cursor < text.length) container.append(document.createTextNode(text.slice(cursor)));
}

function renderMarkdown(container, markdown) {
  container.replaceChildren();
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^\s*```/.test(line)) {
      i++;
      const codeLines = [];
      while (i < lines.length && !/^\s*```/.test(lines[i])) codeLines.push(lines[i++]);
      if (i < lines.length) i++;
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = codeLines.join('\n');
      pre.append(code);
      container.append(pre);
      continue;
    }
    const heading = line.match(/^\s*(#{1,3})\s+(.+)$/);
    if (heading) {
      const el = document.createElement(`h${heading[1].length + 1}`);
      renderInline(el, heading[2]);
      container.append(el);
      i++;
      continue;
    }
    const itemMatch = line.match(/^\s*(?:([-*+])\s+|(\d+)[.)]\s+)(.*)$/);
    if (itemMatch) {
      const ordered = Boolean(itemMatch[2]);
      const list = document.createElement(ordered ? 'ol' : 'ul');
      while (i < lines.length) {
        const item = lines[i].match(/^\s*(?:([-*+])\s+|(\d+)[.)]\s+)(.*)$/);
        if (!item || Boolean(item[2]) !== ordered) break;
        const li = document.createElement('li');
        renderInline(li, item[3]);
        list.append(li);
        i++;
      }
      container.append(list);
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quote = document.createElement('blockquote');
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        const p = document.createElement('p');
        renderInline(p, lines[i++].replace(/^\s*>\s?/, ''));
        quote.append(p);
      }
      container.append(quote);
      continue;
    }
    const paragraphLines = [];
    while (i < lines.length && lines[i].trim() &&
      !/^\s*(?:#{1,3}\s|[-*+]\s+|\d+[.)]\s+|>\s?|```)/.test(lines[i])) {
      paragraphLines.push(lines[i++].trim());
    }
    const p = document.createElement('p');
    renderInline(p, paragraphLines.join(' '));
    container.append(p);
  }
}

function appendMessage(list, role, content, markdown = false) {
  const item = document.createElement('div');
  item.className = `guide-message guide-message--${role}`;
  const label = document.createElement('span');
  label.className = 'guide-message__label';
  label.textContent = role === 'user' ? 'Tu' : 'CRIZA Guide';
  const body = document.createElement('div');
  body.className = 'guide-message__content';
  if (markdown) renderMarkdown(body, content);
  else body.textContent = content;
  item.append(label, body);
  list.append(item);
  list.scrollTop = list.scrollHeight;
  return item;
}

export function mountGuideAssistant(rootElement, currentPath = '/') {
  const host = document.createElement('div');
  host.className = 'guide-assistant';
  host.innerHTML = `
    <button class="guide-launcher" type="button" aria-label="Abrir tutor CRIZA Guide" aria-expanded="false">
      <span class="guide-launcher__orb" aria-hidden="true"><span></span></span>
      <span class="guide-launcher__text">Ajuda</span>
    </button>
    <button class="guide-restore" type="button" aria-label="Mostrar CRIZA Guide" title="Mostrar CRIZA Guide" hidden>
      <span class="guide-launcher__orb" aria-hidden="true"><span></span></span>
    </button>
    <section class="guide-panel" aria-label="CRIZA Guide" hidden>
      <header class="guide-header">
        <span class="guide-header__orb" aria-hidden="true"><span></span></span>
        <div class="guide-header__copy"><strong>CRIZA Guide</strong><small>Tutor de utilização da plataforma</small></div>
        <button class="guide-hide" type="button" aria-label="Ocultar CRIZA Guide" title="Ocultar CRIZA Guide">−</button>
        <button class="guide-close" type="button" aria-label="Fechar assistente">×</button>
      </header>
      <div class="guide-context">A orientar em: <strong></strong></div>
      <div class="guide-messages" aria-live="polite">
        <div class="guide-welcome"><strong>Olá! Sou o CRIZA Guide.</strong><p>Estou aqui para te explicar como utilizar as ferramentas e funcionalidades da plataforma.</p></div>
        <div class="guide-quick-prompts"></div>
      </div>
      <form class="guide-form">
        <label class="sr-only" for="guide-input">Escreve a tua dúvida</label>
        <textarea id="guide-input" rows="1" maxlength="2000" placeholder="Como posso ajudar-te?" required></textarea>
        <button type="submit" aria-label="Enviar pergunta">↑</button>
      </form>
      <p class="guide-footnote">Orientação sobre a plataforma · Não substitui o Assistente Médico</p>
    </section>`;
  rootElement.append(host);

  const launcher = host.querySelector('.guide-launcher');
  const restore = host.querySelector('.guide-restore');
  const panel = host.querySelector('.guide-panel');
  const close = host.querySelector('.guide-close');
  const hide = host.querySelector('.guide-hide');
  const HIDDEN_KEY = 'criza-guide-hidden';

  const setHidden = (hidden) => {
    host.classList.toggle('is-hidden', hidden);
    launcher.hidden = hidden;
    restore.hidden = !hidden;
    if (hidden) panel.hidden = true;
    try { localStorage.setItem(HIDDEN_KEY, String(hidden)); } catch { /* armazenamento indisponível */ }
  };

  try {
    if (localStorage.getItem(HIDDEN_KEY) === 'true') setHidden(true);
  } catch { /* armazenamento indisponível */ }
  const messages = host.querySelector('.guide-messages');
  const quick = host.querySelector('.guide-quick-prompts');
  const form = host.querySelector('.guide-form');
  const input = host.querySelector('#guide-input');
  const page = PAGE_NAMES[currentPath] ? currentPath : '/';
  const history = [];
  let pending = false;

  host.querySelector('.guide-context strong').textContent = PAGE_NAMES[page] || 'Início';
  QUICK_PROMPTS.forEach((prompt) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guide-quick-prompt';
    button.textContent = prompt;
    button.addEventListener('click', () => { input.value = prompt; form.requestSubmit(); });
    quick.append(button);
  });

  const setOpen = (open) => {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    if (open) input.focus();
  };
  launcher.addEventListener('click', () => setOpen(panel.hidden));
  restore.addEventListener('click', () => setHidden(false));
  hide.addEventListener('click', () => setHidden(true));
  close.addEventListener('click', () => setOpen(false));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || pending) return;
    pending = true;
    input.value = '';
    quick.remove();
    appendMessage(messages, 'user', message);
    const waiting = appendMessage(messages, 'assistant', 'A preparar uma orientação…');
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      const result = await apiRequest('/api/guide/chat', {
        method: 'POST',
        body: JSON.stringify({ message, page, history: history.slice(-8) }),
        timeoutMs: 45000,
      });
      renderMarkdown(waiting.querySelector('.guide-message__content'), result.response);
      history.push({ role: 'user', content: message }, { role: 'assistant', content: result.response });
    } catch (error) {
      waiting.querySelector('.guide-message__content').textContent = error.message || 'Não foi possível obter uma resposta. Tenta novamente.';
    } finally {
      pending = false;
      submit.disabled = false;
      input.focus();
    }
  });

  // Na página do Assistente, ancora o botão fora da caixa de composição.
  // A distância é calculada a partir do topo real do compositor, não por um valor fixo.
  let observedComposer = null;
  let composerResizeObserver = null;
  const syncComposerAnchor = () => {
    const composerElement = currentPath === '/assistant'
      ? rootElement.querySelector('.assistant-page .composer-wrapper')
      : null;

    if (composerElement !== observedComposer) {
      composerResizeObserver?.disconnect();
      observedComposer = composerElement;
      if (observedComposer && composerResizeObserver) composerResizeObserver.observe(observedComposer);
    }

    if (!composerElement || !composerElement.isConnected || composerElement.getClientRects().length === 0) {
      host.style.removeProperty('--guide-bottom-offset');
      return;
    }

    const composerTop = composerElement.getBoundingClientRect().top;
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    const bottomOffset = Math.max(88, Math.ceil(viewportHeight - composerTop + 14));
    host.style.setProperty('--guide-bottom-offset', `${bottomOffset}px`);
  };

  if (typeof ResizeObserver !== 'undefined') {
    composerResizeObserver = new ResizeObserver(syncComposerAnchor);
  }
  const composerMutationObserver = typeof MutationObserver !== 'undefined'
    ? new MutationObserver(syncComposerAnchor)
    : null;
  composerMutationObserver?.observe(rootElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  window.addEventListener('resize', syncComposerAnchor);
  window.visualViewport?.addEventListener('resize', syncComposerAnchor);
  window.visualViewport?.addEventListener('scroll', syncComposerAnchor);
  syncComposerAnchor();

  return () => {
    composerResizeObserver?.disconnect();
    composerMutationObserver?.disconnect();
    window.removeEventListener('resize', syncComposerAnchor);
    window.visualViewport?.removeEventListener('resize', syncComposerAnchor);
    window.visualViewport?.removeEventListener('scroll', syncComposerAnchor);
    host.remove();
  };
}
