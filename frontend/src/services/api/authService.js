import { API_BASE_URL } from '../../config/env.js';
import { authStore } from '../../stores/auth/authStore.js';
import { requireSupabase } from './supabaseClient.js';

const USERS_DB_KEY = 'criza_users_db';
const CURRENT_USER_KEY = 'criza_current_user';
const USER_KEY_PREFIX = 'criza_user_';

function authHeaders() {
  const token = authStore.getState().accessToken;
  return token && !token.startsWith('sim-') ? { Authorization: `Bearer ${token}` } : {};
}

function requireAuthenticatedUser(userId) {
  const session = authStore.getState();
  if (!session.accessToken || session.accessToken.startsWith('sim-') || !session.user?.id) return false;
  return String(session.user.id) === String(userId);
}

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch (_) { return fallback; }
}

function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}

function readUsersDb() {
  const users = readJson(USERS_DB_KEY, []);
  return Array.isArray(users) ? users : [];
}

function writeUsersDb(users) {
  writeJson(USERS_DB_KEY, users);
}

function userStorageKey(userId) {
  return `${USER_KEY_PREFIX}${userId || 'demo'}`;
}

export function buildStructuredProfile(data = {}) {
  const identity = data.identity || {};
  const trajectory = data.trajectory || {};
  const skills = data.skills || {};
  const learning = data.learning || {};
  const goals = data.goals || {};
  const assistant = data.assistant || {};

  const resolvedCourse = identity.course === 'Outro' && identity.customCourse
    ? identity.customCourse
    : (identity.course || '');

  return {
    'Contexto Académico': {
      nomeCompleto: identity.fullName || '',
      nomePreferido: identity.preferredName || '',
      pais: identity.country || '',
      localizacao: identity.academicLocation || '',
      areaCientifica: identity.field || '',
      curso: resolvedCourse,
      instituicao: identity.institution || '',
      anoAcademico: identity.year || '',
      regime: identity.studyMode || '',
    },
    'Percurso e Disciplinas': {
      disciplinasActivas: trajectory.currentSubjects || [],
      conteudosEstudados: trajectory.studiedTopics || [],
      maioresDificuldades: trajectory.difficultSubjects || [],
      areasAcompanhamento: trajectory.supportAreas || [],
    },
    'Conhecimentos e Competências': {
      nivelGeral: skills.generalLevel || '',
      nivelPorDisciplina: skills.subjectLevels || {},
      competenciasDominadas: skills.masteredSkills || [],
      areasMelhorar: skills.skillsToImprove || [],
      experienciaPratica: skills.practicalExperience || '',
    },
    'Preferências de Aprendizagem': {
      metodologia: learning.methodology || '',
      formatos: learning.formats || [],
      profundidade: learning.explanationDepth || '',
      ritmo: learning.learningPace || '',
      casosClinicos: learning.clinicalPracticeInterest || '',
    },
    'Objectivos e Rotina': {
      objectivosPrioritarios: goals.primaryGoals || [],
      preparacaoExames: goals.examPrep || '',
      exameEspecifico: goals.examTarget || '',
      competenciasFoco: goals.competencyFocus || [],
      investigacao: goals.scientificResearch || '',
      tempoDisponivel: goals.dailyStudyTime || '',
      horariosEstudo: goals.studySchedule || [],
    },
    'Personalização do Assistente': {
      idioma: assistant.language || '',
      modoInteracao: assistant.interactionMode || '',
      tom: assistant.communicationTone || '',
      estiloOrientacao: assistant.guidanceStyle || '',
      apresentacaoRespostas: assistant.responsePresentation || [],
    },
  };
}

function normalizeOnboarding(raw) {
  const base = emptyOnboarding();
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawData = source.data && typeof source.data === 'object' ? source.data : {};

  // Graceful migration from legacy 10-step sections if present
  const legacyPersonal = rawData.personal || {};
  const legacyAcademic = rawData.academic || {};
  const legacyTrajectory = rawData.trajectory || {};
  const legacySkills = rawData.skills || {};
  const legacyLearning = rawData.learningStyle || {};
  const legacyGoals = rawData.goals || {};
  const legacyInteraction = rawData.interaction || {};

  const identity = {
    ...base.data.identity,
    ...(legacyPersonal.fullName ? { fullName: legacyPersonal.fullName } : {}),
    ...(legacyPersonal.preferredName ? { preferredName: legacyPersonal.preferredName } : {}),
    ...(legacyPersonal.country ? { country: legacyPersonal.country } : {}),
    ...((legacyPersonal.city || legacyPersonal.region) ? { academicLocation: [legacyPersonal.city, legacyPersonal.region].filter(Boolean).join(', ') } : {}),
    ...(legacyAcademic.field ? { field: legacyAcademic.field } : {}),
    ...(legacyAcademic.course ? { course: legacyAcademic.course } : {}),
    ...(legacyAcademic.institution ? { institution: legacyAcademic.institution } : {}),
    ...(legacyAcademic.year ? { year: legacyAcademic.year } : {}),
    ...(legacyAcademic.mode ? { studyMode: legacyAcademic.mode } : {}),
    ...(rawData.identity && typeof rawData.identity === 'object' ? rawData.identity : {}),
  };

  const trajectory = {
    ...base.data.trajectory,
    ...(Array.isArray(legacyTrajectory.subjects) ? { currentSubjects: legacyTrajectory.subjects } : {}),
    ...(Array.isArray(legacyTrajectory.difficultSubjects) ? { difficultSubjects: legacyTrajectory.difficultSubjects } : {}),
    ...(rawData.trajectory && typeof rawData.trajectory === 'object' ? rawData.trajectory : {}),
  };

  const skills = {
    ...base.data.skills,
    ...(legacySkills.knowledgeLevel ? { generalLevel: legacySkills.knowledgeLevel } : {}),
    ...(Array.isArray(legacySkills.strongAreas) ? { masteredSkills: legacySkills.strongAreas } : {}),
    ...(Array.isArray(legacySkills.improveAreas) ? { skillsToImprove: legacySkills.improveAreas } : {}),
    ...(legacySkills.clinicalExperience ? { practicalExperience: legacySkills.clinicalExperience } : {}),
    ...(rawData.skills && typeof rawData.skills === 'object' ? rawData.skills : {}),
  };

  const learning = {
    ...base.data.learning,
    ...(legacyLearning.style ? { methodology: legacyLearning.style } : {}),
    ...(legacyLearning.format ? { formats: [legacyLearning.format] } : {}),
    ...(legacyLearning.depth ? { explanationDepth: legacyLearning.depth } : {}),
    ...(legacyLearning.clinicalCases ? { clinicalPracticeInterest: legacyLearning.clinicalCases } : {}),
    ...(rawData.learning && typeof rawData.learning === 'object' ? rawData.learning : {}),
  };

  const goals = {
    ...base.data.goals,
    ...(Array.isArray(legacyGoals.top) && legacyGoals.top.length
      ? { primaryGoals: legacyGoals.top }
      : Array.isArray(legacyGoals.selected)
        ? { primaryGoals: legacyGoals.selected }
        : {}),
    ...(legacyTrajectory.examPrep ? { examTarget: legacyTrajectory.examPrep } : {}),
    ...(legacyLearning.schedule ? { studySchedule: [legacyLearning.schedule] } : {}),
    ...(rawData.goals && typeof rawData.goals === 'object' ? rawData.goals : {}),
  };

  const assistant = {
    ...base.data.assistant,
    ...((legacyInteraction.language || legacyPersonal.language) ? { language: legacyInteraction.language || legacyPersonal.language } : {}),
    ...(legacyInteraction.mode ? { interactionMode: legacyInteraction.mode } : {}),
    ...(legacyInteraction.tone ? { communicationTone: legacyInteraction.tone } : {}),
    ...(legacyInteraction.tutorStyle ? { guidanceStyle: legacyInteraction.tutorStyle } : {}),
    ...(rawData.assistant && typeof rawData.assistant === 'object' ? rawData.assistant : {}),
  };

  return {
    completed: Boolean(source.completed),
    currentStep: Math.min(6, Math.max(1, Number(source.currentStep) || 1)),
    reviewMode: Boolean(source.reviewMode),
    consent: Boolean(source.consent),
    termsAccepted: Boolean(source.termsAccepted),
    data: {
      identity,
      trajectory,
      skills,
      learning,
      goals,
      assistant,
    },
    structuredProfile: source.structuredProfile || null,
  };
}

function withOnboarding(user) {
  const source = user || {};
  const id = String(source.id || 'demo');
  const stored = readJson(userStorageKey(id), null);
  const avatarUrl = typeof source.avatarUrl === 'string' && source.avatarUrl
    ? source.avatarUrl
    : (typeof stored?.avatarUrl === 'string' ? stored.avatarUrl : '');
  return {
    ...source,
    id,
    avatarUrl,
    onboarding: normalizeOnboarding(stored?.onboarding || source.onboarding),
  };
}

function syncDbUser(user) {
  const users = readUsersDb().filter((item) => String(item.id) !== String(user.id));
  users.push(user);
  writeUsersDb(users);
  writeJson(userStorageKey(user.id), user);
  return user;
}

function setCurrentUser(user) {
  const normalized = withOnboarding(user);
  writeJson(CURRENT_USER_KEY, normalized);
  writeJson(userStorageKey(normalized.id), normalized);
  const session = authStore.getState();
  // A local profile must never inherit another account's authenticated token.
  if (session.accessToken && String(session.user?.id) !== String(normalized.id)) {
    authStore.clearSession();
  }
  window.dispatchEvent(new CustomEvent('criza:user-changed'));
  return normalized;
}

export function emptyOnboarding() {
  return {
    completed: false,
    currentStep: 1,
    reviewMode: false,
    consent: true,
    termsAccepted: false,
    data: {
      identity: {
        fullName: '',
        preferredName: '',
        country: '',
        academicLocation: '',
        field: '',
        course: '',
        customCourse: '',
        institution: '',
        year: '',
        studyMode: '',
      },
      trajectory: {
        currentSubjects: [],
        studiedTopics: [],
        difficultSubjects: [],
        supportAreas: [],
      },
      skills: {
        generalLevel: '',
        subjectLevels: {},
        masteredSkills: [],
        skillsToImprove: [],
        practicalExperience: '',
      },
      learning: {
        methodology: '',
        formats: [],
        explanationDepth: '',
        learningPace: '',
        clinicalPracticeInterest: '',
      },
      goals: {
        primaryGoals: [],
        examPrep: '',
        examTarget: '',
        competencyFocus: [],
        scientificResearch: '',
        dailyStudyTime: '',
        studySchedule: [],
      },
      assistant: {
        language: '',
        interactionMode: '',
        communicationTone: '',
        guidanceStyle: '',
        responsePresentation: [],
      },
    },
    structuredProfile: null,
  };
}

export function getUserInitials(name, email = '') {
  const raw = String(name || '').trim() || String(email || '').split('@')[0] || 'U';
  const cleaned = raw
    .replace(/^(Dr\.|Dra\.|Prof\.|Enf\.)\s+/i, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  const single = parts[0] || 'U';
  return single.slice(0, 2).toUpperCase();
}

export function getUserAvatarUrl(user) {
  const target = user || getCurrentUser();
  if (!target) return '';
  if (typeof target.avatarUrl === 'string' && target.avatarUrl) return target.avatarUrl;
  const stored = readJson(userStorageKey(target.id), null);
  return typeof stored?.avatarUrl === 'string' ? stored.avatarUrl : '';
}

export function getUserAcademicSubtitle(user) {
  const target = user || getCurrentUser();
  const id = target?.onboarding?.data?.identity || {};
  const course = id.course === 'Outro' && id.customCourse ? id.customCourse : id.course;
  const parts = [course, id.year].filter(Boolean);
  if (parts.length) return parts.join(' · ');
  if (id.field) return id.field;
  const legacyCurso = target?.onboarding?.structuredProfile?.['Contexto Académico']?.curso;
  if (legacyCurso) return legacyCurso;
  return 'Estudante';
}

export function getCurrentUser() {
  const stored = readJson(CURRENT_USER_KEY, null);
  return stored && typeof stored === 'object' && stored.id ? withOnboarding(stored) : null;
}

export function getCurrentStoredUser() {
  return getCurrentUser() || {
    id: 'demo',
    name: 'Utilizador CRIZA',
    email: 'convidado@criza.ai',
    avatarUrl: '',
    onboarding: emptyOnboarding(),
  };
}

export function getDisplayName(user = null) {
  const target = user || getCurrentUser();
  const preferred = String(
    target?.onboarding?.data?.identity?.preferredName ||
    target?.onboarding?.data?.personal?.preferredName ||
    ''
  ).trim();
  const name = String(target?.name || '').trim();
  return preferred || name || 'Estudante';
}

export function getSavedUsers() {
  return readUsersDb().map((item) => withOnboarding(item));
}

export function switchToSavedAccount(userId) {
  const target = readUsersDb().find((item) => String(item.id) === String(userId));
  if (!target) return null;
  const hydrated = setCurrentUser(withOnboarding(target));
  // Saved browser profiles are local profiles, not authenticated server sessions.
  // The user must sign in to obtain a valid bearer token for this account.
  authStore.clearSession();
  return hydrated;
}

export function getOnboarding(userId) {
  const user = userId
    ? withOnboarding(readUsersDb().find((item) => String(item.id) === String(userId)) || { id: userId })
    : getCurrentUser();
  return user?.onboarding || emptyOnboarding();
}

export function saveOnboarding(userId, onboarding, { syncRemote = true, emitEvent = true } = {}) {
  const id = String(userId || getCurrentStoredUser().id);
  const current = getCurrentUser() || getCurrentStoredUser();
  const normalizedOnboarding = normalizeOnboarding(onboarding);
  const next = { ...current, id, onboarding: normalizedOnboarding };
  const dbUser = readUsersDb().find((item) => String(item.id) === id) || next;
  syncDbUser({ ...dbUser, onboarding: next.onboarding });
  if (emitEvent) {
    setCurrentUser(next);
  } else {
    writeJson(CURRENT_USER_KEY, next);
    writeJson(userStorageKey(next.id), next);
  }
  if (syncRemote) {
    syncOnboarding(id, next.onboarding, { email: next.email, name: next.name, avatarUrl: next.avatarUrl });
  }
  return next.onboarding;
}

export async function syncOnboarding(userId, onboarding, meta = {}) {
  const id = String(userId || getCurrentStoredUser().id);
  if (!requireAuthenticatedUser(id)) return { ok: false, reason: 'authentication_required' };
  const normalized = normalizeOnboarding(onboarding);
  const users = readUsersDb();
  const index = users.findIndex((item) => String(item.id) === id);
  if (index >= 0) {
    users[index] = { ...users[index], onboarding: normalized };
    writeUsersDb(users);
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/onboarding/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ onboarding: normalized }),
    });
    if (!response.ok) return { ok: false, status: response.status };
  } catch {
    // Keep the local copy; report that remote synchronization did not complete.
    return { ok: false, reason: 'network_error' };
  }
  return { ok: true };
}

export async function syncProfileToBackend(user) {
  if (!user?.id || user.id === 'demo' || !requireAuthenticatedUser(user.id)) {
    return { ok: false, reason: 'authentication_required' };
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/profile/${encodeURIComponent(user.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({
        name: user.name || null,
        avatarUrl: typeof user.avatarUrl === 'string' ? user.avatarUrl : '',
        onboarding: user.onboarding || null,
      }),
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}

export async function hydrateProfileFromBackend(targetUser = null) {
  const user = targetUser || getCurrentUser();
  if (!user?.id || user.id === 'demo') return null;

  try {
    let remoteProfile = null;
    const byId = await fetch(`${API_BASE_URL}/api/profile/${encodeURIComponent(user.id)}`, { headers: authHeaders() });
    if (byId.ok) {
      const payload = await byId.json();
      remoteProfile = payload?.profile || null;
    }
    if (!remoteProfile && user.email) {
      const byEmail = await fetch(`${API_BASE_URL}/api/profile/by-email?email=${encodeURIComponent(user.email)}`, { headers: authHeaders() });
      if (byEmail.ok) {
        const payload = await byEmail.json();
        remoteProfile = payload?.profile || null;
      }
    }
    if (!remoteProfile) return null;

    const latestLocal = readJson(userStorageKey(user.id), user) || user;
    let changed = false;
    const merged = { ...latestLocal };

    if (!merged.avatarUrl && remoteProfile.avatar_url) {
      merged.avatarUrl = remoteProfile.avatar_url;
      changed = true;
    }
    if ((!merged.name || merged.name === merged.email?.split('@')[0]) && remoteProfile.name) {
      merged.name = remoteProfile.name;
      changed = true;
    }
    if (remoteProfile.onboarding) {
      const localEmpty = !merged.onboarding?.completed && !(merged.onboarding?.data?.identity?.fullName);
      if (localEmpty && (remoteProfile.onboarding.completed || remoteProfile.onboarding.data?.identity?.fullName)) {
        merged.onboarding = normalizeOnboarding(remoteProfile.onboarding);
        changed = true;
      }
    }

    if (changed) {
      syncDbUser(merged);
      const active = getCurrentUser();
      if (active && String(active.id) === String(merged.id)) {
        setCurrentUser(merged);
      }
    }
    return merged;
  } catch {
    return null;
  }
}

export async function fetchRemoteOnboarding(userId) {
  const id = String(userId || getCurrentStoredUser().id);
  try {
    const resp = await fetch(`${API_BASE_URL}/api/onboarding/${encodeURIComponent(id)}`, { headers: authHeaders() });
    if (!resp.ok) return null;
    const payload = await resp.json();
    return payload?.onboarding ? normalizeOnboarding(payload.onboarding) : null;
  } catch {
    return null;
  }
}

export function updateUserProfile(patch = {}, { syncRemote = true } = {}) {
  const current = getCurrentUser();
  if (!current) return null;
  const next = {
    ...current,
    ...patch,
    avatarUrl: typeof patch.avatarUrl === 'string' ? patch.avatarUrl : (current.avatarUrl || ''),
    onboarding: patch.onboarding ? normalizeOnboarding(patch.onboarding) : current.onboarding,
  };
  syncDbUser(next);
  setCurrentUser(next);
  if (syncRemote) {
    syncProfileToBackend(next);
  }
  return next;
}

async function apiRequest(path, method = 'GET', payload = null) {
  const token = authStore.getState().accessToken;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.detail || 'Não foi possível concluir a operação.');
  return data;
}

function normalizeSupabaseUser(user, onboarding = {}) {
  const metadata = user?.user_metadata || {};
  return {
    id: String(user.id),
    email: user.email || '',
    name: metadata.full_name || metadata.name || user.email?.split('@')[0] || 'Estudante',
    provider: 'supabase',
    avatarUrl: metadata.avatar_url || '',
    onboarding,
  };
}

async function activateSupabaseSession(session) {
  if (!session?.access_token || !session?.user?.id) {
    throw new Error('A sessão devolvida pelo Supabase é inválida.');
  }

  authStore.setSession({
    accessToken: session.access_token,
    user: normalizeSupabaseUser(session.user),
  });

  const payload = await apiRequest('/api/auth/me');
  const user = withOnboarding(payload.user || normalizeSupabaseUser(session.user));
  syncDbUser(user);
  setCurrentUser(user);
  authStore.setSession({
    accessToken: session.access_token,
    user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl || '' },
  });

  return { access_token: session.access_token, user_id: user.id, email: user.email, name: user.name, user };
}

export async function registerAccount({ name, email, password }) {
  const client = requireSupabase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  if (!cleanEmail) throw new Error('Indique um email válido.');
  if (!cleanName) throw new Error('Indique o seu nome completo.');
  if (String(password || '').length < 10) throw new Error('A palavra-passe deve ter pelo menos 10 caracteres.');

  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password: String(password),
    options: { data: { full_name: cleanName } },
  });
  if (error) throw new Error(error.message || 'Não foi possível criar a conta.');
  if (!data.session) return { requiresEmailConfirmation: true, email: cleanEmail };
  return activateSupabaseSession(data.session);
}

export async function loginAccount({ email, password }) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
  });
  if (error) throw new Error(error.message || 'Credenciais inválidas.');
  return activateSupabaseSession(data.session);
}

export async function loginWithGoogleSimulated() {
  throw new Error('A autenticação Google está temporariamente desativada.');
}

export async function initializeSupabaseSession() {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (data.session) return activateSupabaseSession(data.session);
  authStore.clearSession();
  return null;
}

export async function requestPasswordReset(email) {
  const client = requireSupabase();
  const redirectTo = `${window.location.origin}/reset-password`;
  const { error } = await client.auth.resetPasswordForEmail(String(email || '').trim().toLowerCase(), { redirectTo });
  if (error) throw new Error(error.message || 'Não foi possível solicitar a recuperação.');
  return { ok: true };
}

export async function updateRecoveredPassword(password) {
  const client = requireSupabase();
  if (String(password || '').length < 10) throw new Error('A palavra-passe deve ter pelo menos 10 caracteres.');
  const { error } = await client.auth.updateUser({ password: String(password) });
  if (error) throw new Error(error.message || 'Não foi possível atualizar a palavra-passe.');
  return { ok: true };
}

export async function register(data) { return registerAccount(data); }
export async function login(data) { return loginAccount(data); }

export async function getAuthProfiles() {
  const payload = await apiRequest('/api/auth/profiles');
  return { profiles: payload.profiles || [] };
}

export async function getCurrentUserProfile() {
  const payload = await apiRequest('/api/auth/me');
  return payload.user || null;
}

export async function logout() {
  try {
    const client = requireSupabase();
    await client.auth.signOut();
  } finally {
    authStore.clearSession();
    try { localStorage.removeItem(CURRENT_USER_KEY); } catch (_) {}
    window.dispatchEvent(new CustomEvent('criza:user-changed'));
  }
}


// Keep the API bearer token synchronized when Supabase refreshes or revokes a session.
try {
  const client = requireSupabase();
  client.auth.onAuthStateChange((event, session) => {
    if (session?.access_token && session?.user) {
      const currentUser = authStore.getState().user;
      const mappedUser = currentUser?.email === session.user.email
        ? currentUser
        : normalizeSupabaseUser(session.user);
      authStore.setSession({
        accessToken: session.access_token,
        user: {
          id: mappedUser.id,
          email: mappedUser.email,
          name: mappedUser.name,
          avatarUrl: mappedUser.avatarUrl || '',
        },
      });
    } else if (event === 'SIGNED_OUT') {
      authStore.clearSession();
    }
  });
} catch {
  // The app can still render before deployment environment variables are configured.
}
