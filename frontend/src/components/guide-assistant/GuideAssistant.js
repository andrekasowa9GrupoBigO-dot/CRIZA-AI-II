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

function appendMessage(list, role, content) {
  const item = document.createElement('div');
  item.className = `guide-message guide-message--${role}`;
  const label = document.createElement('span');
  label.className = 'guide-message__label';
  label.textContent = role === 'user' ? 'Tu' : 'CRIZA Guide';
  const body = document.createElement('p');
  body.className = 'guide-message__content';
  body.textContent = content;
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
    <section class="guide-panel" aria-label="CRIZA Guide" hidden>
      <header class="guide-header">
        <span class="guide-header__orb" aria-hidden="true"><span></span></span>
        <div class="guide-header__copy"><strong>CRIZA Guide</strong><small>Tutor de utilização da plataforma</small></div>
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
  const panel = host.querySelector('.guide-panel');
  const close = host.querySelector('.guide-close');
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
      waiting.querySelector('.guide-message__content').textContent = result.response;
      history.push({ role: 'user', content: message }, { role: 'assistant', content: result.response });
    } catch (error) {
      waiting.querySelector('.guide-message__content').textContent = error.message || 'Não foi possível obter uma resposta. Tenta novamente.';
    } finally {
      pending = false;
      submit.disabled = false;
      input.focus();
    }
  });

  return () => host.remove();
}
