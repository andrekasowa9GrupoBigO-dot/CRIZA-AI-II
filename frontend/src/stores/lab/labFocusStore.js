export const LAB_FOCUS_KEY = 'criza.labFocus';

export function setLabFocus({ target, label }) {
  try {
    sessionStorage.setItem(LAB_FOCUS_KEY, JSON.stringify({ target, label }));
  } catch (_) {
    /* sessionStorage indisponível */
  }
}

export function consumeLabFocus() {
  try {
    const raw = sessionStorage.getItem(LAB_FOCUS_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(LAB_FOCUS_KEY);
    const parsed = JSON.parse(raw);
    return parsed && parsed.target ? parsed : null;
  } catch (_) {
    return null;
  }
}
