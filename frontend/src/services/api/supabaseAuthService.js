import { requireSupabase } from './supabaseClient.js';
import { authStore } from '../../stores/auth/authStore.js';

const CURRENT_USER_KEY = 'criza_current_user';
const USER_KEY_PREFIX = 'criza_user_';

function readJson(key, fallback = null) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}

function persistIdentity(identity) {
  const metadata = identity.user_metadata || {};
  const existing = readJson(USER_KEY_PREFIX + identity.id, {});
  const user = {
    id: identity.id,
    email: identity.email || '',
    name: metadata.full_name || metadata.name || existing.name || (identity.email || '').split('@')[0] || 'Estudante',
    avatarUrl: metadata.avatar_url || existing.avatarUrl || '',
    onboarding: existing.onboarding || {
      completed: false, currentStep: 1, consent: true, termsAccepted: false,
      data: { identity: {}, trajectory: {}, skills: {}, learning: {}, goals: {}, assistant: {} },
      structuredProfile: null,
    },
  };
  localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
  localStorage.setItem(USER_KEY_PREFIX + identity.id, JSON.stringify(user));
  authStore.setSession({
    accessToken: identity.access_token,
    user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl },
  });
  window.dispatchEvent(new CustomEvent('criza:user-changed'));
  return {
    access_token: identity.access_token,
    token_type: identity.token_type || 'bearer',
    expires_in: identity.expires_in,
    user_id: user.id, email: user.email, name: user.name, user,
  };
}

function applySession(session) {
  if (!session?.access_token || !session.user?.id) {
    authStore.clearSession();
    localStorage.removeItem(CURRENT_USER_KEY);
    return null;
  }
  return persistIdentity({ ...session, ...session.user, access_token: session.access_token });
}

export async function initializeSupabaseAuth() {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (data.session) applySession(data.session);
  else {
    authStore.clearSession();
    localStorage.removeItem(CURRENT_USER_KEY);
  }
  const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
    if (session) applySession(session);
    else {
      authStore.clearSession();
      localStorage.removeItem(CURRENT_USER_KEY);
      window.dispatchEvent(new CustomEvent('criza:user-changed'));
    }
  });
  return () => listener.subscription.unsubscribe();
}

export async function registerAccount({ name, email, password }) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
    options: { data: { full_name: String(name || '').trim() } },
  });
  if (error) throw new Error(error.message);
  if (!data.session) {
    return {
      pending_confirmation: true,
      message: 'Conta criada. Confirme o endereço de e-mail através da mensagem enviada pelo Supabase para concluir o acesso.',
    };
  }
  return applySession(data.session);
}

export async function loginAccount({ email, password }) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
  });
  if (error) throw new Error(error.message);
  return applySession(data.session);
}

export async function loginWithGoogleSimulated() {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + '/auth' },
  });
  if (error) throw new Error(error.message);
}

export async function logout() {
  const client = requireSupabase();
  const { error } = await client.auth.signOut();
  if (error) throw new Error(error.message);
  authStore.clearSession();
  localStorage.removeItem(CURRENT_USER_KEY);
  window.dispatchEvent(new CustomEvent('criza:user-changed'));
}
