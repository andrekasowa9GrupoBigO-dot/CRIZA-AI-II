import test from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  data = new Map();
  getItem(key) { return this.data.has(key) ? this.data.get(key) : null; }
  setItem(key, value) { this.data.set(key, String(value)); }
  removeItem(key) { this.data.delete(key); }
}

globalThis.localStorage = new MemoryStorage();
globalThis.window = { dispatchEvent() {}, location: { origin: 'http://localhost' } };
globalThis.CustomEvent = class CustomEvent { constructor(type) { this.type = type; } };

const auth = await import('../src/services/api/authService.js');
const { authStore } = await import('../src/stores/auth/authStore.js');

function signedIn(id = 'user-123', token = 'real-token-for-tests-12345678901234567890') {
  authStore.setSession({ accessToken: token, user: { id, email: 'student@example.org', name: 'Student' } });
}

test('profile synchronization requires a matching real authenticated session', async () => {
  signedIn('user-a');
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response('{}', { status: 200 }); };

  const result = await auth.syncProfileToBackend({ id: 'user-b', name: 'Other' });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'authentication_required');
  assert.equal(called, false);
});

test('profile synchronization sends bearer token and only supported profile fields', async () => {
  signedIn();
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ profile: { id: 'user-123' } }), { status: 200 });
  };

  const result = await auth.syncProfileToBackend({
    id: 'user-123',
    email: 'student@example.org',
    name: 'Student',
    avatarUrl: 'https://example.org/avatar.png',
    onboarding: { completed: true },
  });

  assert.equal(result.ok, true);
  assert.equal(request.options.headers.Authorization, 'Bearer real-token-for-tests-12345678901234567890');
  const body = JSON.parse(request.options.body);
  assert.deepEqual(Object.keys(body).sort(), ['avatarUrl', 'name', 'onboarding']);
  assert.equal('email' in body, false);
});

test('profile synchronization reports non-2xx responses as failures', async () => {
  signedIn();
  globalThis.fetch = async () => new Response('{"detail":"unauthorized"}', { status: 401 });

  const result = await auth.syncProfileToBackend({ id: 'user-123', name: 'Student' });

  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
});

test('onboarding synchronization requires the matching authenticated account', async () => {
  signedIn('user-a');
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response('{}', { status: 200 }); };

  const result = await auth.syncOnboarding('user-b', { completed: true });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'authentication_required');
  assert.equal(called, false);
});

test('switching to a saved local account never creates a simulated bearer token', () => {
  signedIn('server-account');
  localStorage.setItem('criza_users_db', JSON.stringify([
    { id: 'local-account', name: 'Local Account', email: 'local@example.org' },
  ]));

  const switched = auth.switchToSavedAccount('local-account');

  assert.equal(switched.id, 'local-account');
  assert.equal(authStore.getState().accessToken, null);
  assert.equal(authStore.getState().isAuthenticated, false);
});
