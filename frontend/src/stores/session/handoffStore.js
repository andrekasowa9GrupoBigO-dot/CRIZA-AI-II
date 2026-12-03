const PROMPT_KEY = 'criza.pendingPrompt';
const TRAINING_KEY = 'criza.pendingTrainingAgent';

function readValue(key) {
  try {
    return sessionStorage.getItem(key) || '';
  } catch (_) {
    return '';
  }
}

function writeValue(key, value) {
  try {
    const text = String(value || '').trim();
    if (text) sessionStorage.setItem(key, text);
    else sessionStorage.removeItem(key);
  } catch (_) {
    /* sessionStorage indisponível */
  }
}

function consumeValue(key) {
  const value = readValue(key);
  try {
    sessionStorage.removeItem(key);
  } catch (_) {
    /* sessionStorage indisponível */
  }
  return value;
}

export function queuePrompt(prompt) {
  writeValue(PROMPT_KEY, prompt);
}

export function consumePrompt() {
  return consumeValue(PROMPT_KEY);
}

export function queueTrainingAgent(agent) {
  writeValue(TRAINING_KEY, agent);
}

export function consumeTrainingAgent() {
  return consumeValue(TRAINING_KEY);
}
