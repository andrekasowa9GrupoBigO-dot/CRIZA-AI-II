import { Store } from '../Store.js';

class ConversationStore extends Store {
  constructor() {
    super({
      conversations: [],
      activeConversationId: null,
      messages: [],
      isLoading: false,
      error: null,
    });
  }

  addMessage(role, content) {
    if (!['user', 'assistant'].includes(role) || !content) return;
    this.setState((state) => ({ messages: [...state.messages, { role, content }].slice(-20) }));
  }

  clear() {
    this.setState({ messages: [], activeConversationId: null });
  }
}

export const conversationStore = new ConversationStore();
