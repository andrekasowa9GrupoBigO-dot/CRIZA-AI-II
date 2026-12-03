import { WS_BASE_URL } from '../../config/env.js';

export function createChatWebSocket(conversationId, handlers = {}) {
  const wsUrl = `${WS_BASE_URL}/ws/chat/${encodeURIComponent(conversationId)}`;
  const socket = new WebSocket(wsUrl);

  socket.addEventListener('open', () => handlers.onOpen?.(socket));
  socket.addEventListener('message', (event) => {
    try {
      handlers.onMessage?.(JSON.parse(event.data));
    } catch {
      handlers.onMessage?.({ type: 'error', text: 'Resposta WebSocket inválida' });
    }
  });
  socket.addEventListener('close', () => handlers.onClose?.());
  socket.addEventListener('error', () => handlers.onError?.());
  return socket;
}
