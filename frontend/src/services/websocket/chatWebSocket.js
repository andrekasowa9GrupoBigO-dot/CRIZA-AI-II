import { WS_BASE_URL } from '../../config/env.js';
import { authStore } from '../../stores/auth/authStore.js';

export function createChatWebSocket(conversationId, handlers = {}) {
  const token = authStore.getState().accessToken;
  if (!token) {
    throw new Error('Inicie sessão para utilizar o canal de voz em tempo real.');
  }

  const wsUrl = `${WS_BASE_URL}/ws/chat/${encodeURIComponent(conversationId)}`;
  const socket = new WebSocket(wsUrl);

  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ type: 'auth', access_token: token }));
    handlers.onOpen?.(socket);
  });
  socket.addEventListener('message', (event) => {
    try {
      handlers.onMessage?.(JSON.parse(event.data));
    } catch {
      handlers.onMessage?.({ type: 'error', text: 'Resposta WebSocket inválida' });
    }
  });
  socket.addEventListener('close', (event) => handlers.onClose?.(event));
  socket.addEventListener('error', () => handlers.onError?.());
  return socket;
}
