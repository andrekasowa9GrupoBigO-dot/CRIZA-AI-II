const INDEX_KEY = 'criza.assistant.conversations';
const MAX_CONVERSATIONS = 40;

export function listConversations() {
  try {
    const parsed = JSON.parse(localStorage.getItem(INDEX_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string')
      .map((item) => ({
        id: item.id,
        title: String(item.title || 'Nova conversa'),
        createdAt: Number(item.createdAt) || Date.now(),
        updatedAt: Number(item.updatedAt) || Number(item.createdAt) || Date.now(),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (_) {
    return [];
  }
}

export function touchConversation(id, title = '') {
  try {
    const conversations = listConversations();
    const existing = conversations.find((item) => item.id === id);
    const nextTitle = existing && existing.title !== 'Nova conversa'
      ? existing.title
      : (String(title || '').trim() || 'Nova conversa');
    const remaining = conversations.filter((item) => item.id !== id);
    remaining.unshift({
      id,
      title: nextTitle,
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
    });
    localStorage.setItem(INDEX_KEY, JSON.stringify(remaining.slice(0, MAX_CONVERSATIONS)));
  } catch (_) {
    /* localStorage indisponível */
  }
}

export function removeConversation(id) {
  try {
    localStorage.setItem(
      INDEX_KEY,
      JSON.stringify(listConversations().filter((item) => item.id !== id)),
    );
  } catch (_) {
    /* localStorage indisponível */
  }
}
