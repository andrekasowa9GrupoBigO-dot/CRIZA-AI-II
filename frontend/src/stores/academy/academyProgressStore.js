const STORAGE_KEY = 'criza_academy_progress';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function defaultState() {
  return {
    completedModules: [],
    quizScores: [],
    flashcards: { reviewed: 0, mastered: 0 },
  };
}

function normalizeState(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const completedModules = Array.isArray(source.completedModules)
    ? source.completedModules.filter((item) => typeof item === 'string')
    : [];
  const quizScores = Array.isArray(source.quizScores)
    ? source.quizScores
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          score: clamp(Number(item.score) || 0, 0, 100),
          total: Math.max(0, Number(item.total) || 0),
          topic: String(item.topic || ''),
          date: String(item.date || new Date().toISOString()),
        }))
    : [];
  const flashcardsSource = source.flashcards && typeof source.flashcards === 'object'
    ? source.flashcards
    : {};
  return {
    completedModules,
    quizScores,
    flashcards: {
      reviewed: Math.max(0, Number(flashcardsSource.reviewed) || 0),
      mastered: Math.max(0, Number(flashcardsSource.mastered) || 0),
    },
  };
}

export function getAcademyProgress() {
  try {
    return normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch (_) {
    return defaultState();
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {
    /* localStorage indisponível */
  }
  return state;
}

export function isModuleComplete(key) {
  return getAcademyProgress().completedModules.includes(key);
}

export function markModuleComplete(key) {
  const state = getAcademyProgress();
  if (key && !state.completedModules.includes(key)) {
    state.completedModules.push(key);
    saveState(state);
  }
  return state;
}

export function recordQuizResult({ score = 0, total = 0, topic = '' } = {}) {
  const state = getAcademyProgress();
  const safeTotal = Math.max(1, Number(total) || 1);
  const percent = clamp(Math.round((Number(score) / safeTotal) * 100), 0, 100);
  state.quizScores.unshift({
    score: percent,
    total: safeTotal,
    topic: String(topic || ''),
    date: new Date().toISOString(),
  });
  state.quizScores = state.quizScores.slice(0, 60);
  return saveState(state);
}

export function recordFlashcard(known) {
  const state = getAcademyProgress();
  state.flashcards.reviewed += 1;
  if (known) state.flashcards.mastered += 1;
  return saveState(state);
}

export function getAcademySummary() {
  const state = getAcademyProgress();
  const totalQuiz = state.quizScores.length;
  const quizAverage = totalQuiz
    ? Math.round(state.quizScores.reduce((sum, item) => sum + item.score, 0) / totalQuiz)
    : 0;
  return {
    completedLessons: state.completedModules.length,
    quizAverage,
    quizAttempts: totalQuiz,
    flashcardsReviewed: state.flashcards.reviewed,
    flashcardsMastered: state.flashcards.mastered,
    completedModules: state.completedModules,
  };
}
