// Entry point: authentication screen, navigation and app start-up.
import { login, signup, logout, refresh, session, sessionEvents } from './api.js';
import { socket } from './socket.js';
import { initNotes } from './notes.js';
import { initChat } from './chat.js';
import { initAdmin, loadAdmin } from './admin.js';
import { $, $$, toast } from './dom.js';

let started = false;

/* ---------- Auth screen ---------- */

function setAuthMessage(text, ok = false) {
  const el = $('#auth-message');
  el.textContent = text;
  el.classList.toggle('ok', ok);
}

function switchAuthTab(tab) {
  $$('[data-auth-tab]').forEach((b) => b.classList.toggle('active', b.dataset.authTab === tab));
  $('#login-form').hidden = tab !== 'login';
  $('#signup-form').hidden = tab !== 'signup';
  setAuthMessage('');
}

async function withBusyForm(form, task) {
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    await task();
  } catch (err) {
    setAuthMessage(err.message);
  } finally {
    button.disabled = false;
  }
}

function onLogin(event) {
  event.preventDefault();
  const { email, password } = event.target.elements;
  withBusyForm(event.target, async () => {
    await login(email.value.trim(), password.value);
    event.target.reset();
    startApp();
  });
}

function onSignup(event) {
  event.preventDefault();
  const { username, email, password } = event.target.elements;
  withBusyForm(event.target, async () => {
    await signup(username.value.trim(), email.value.trim(), password.value);
    setAuthMessage('Account created. Signing you in...', true);
    await login(email.value.trim(), password.value);
    event.target.reset();
    startApp();
  });
}

function showAuth() {
  $('#app-view').hidden = true;
  $('#auth-view').hidden = false;
}

/* ---------- App shell ---------- */

function showView(name) {
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === name));
  $$('.view').forEach((v) => (v.hidden = v.id !== `${name}-view`));
  if (name === 'admin') loadAdmin().catch((err) => toast(err.message, { error: true }));
  if (name === 'chat') $('#chat-form').elements.message.focus();
}

// Reflects the current user and role in the header (re-run when the role changes).
function renderAccount() {
  const { user } = session;
  if (!user) return;
  const isAdmin = user.role === 'admin';
  $('#current-user').textContent = user.username;
  $('#current-role').textContent = user.role;
  $('#current-role').classList.toggle('admin', isAdmin);
  $$('[data-admin-only]').forEach((el) => (el.hidden = !isAdmin));
  if (!isAdmin && !$('#admin-view').hidden) showView('notes');
}

async function startApp() {
  $('#auth-view').hidden = true;
  $('#app-view').hidden = false;
  renderAccount();

  if (started) return;
  started = true;
  initChat();
  initAdmin();
  socket.connect();
  await initNotes().catch((err) => toast(err.message, { error: true }));
}

/* ---------- Wiring ---------- */

$$('[data-auth-tab]').forEach((b) => b.addEventListener('click', () => switchAuthTab(b.dataset.authTab)));
$('#login-form').addEventListener('submit', onLogin);
$('#signup-form').addEventListener('submit', onSignup);
$$('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));
$('#logout-btn').addEventListener('click', logout);

sessionEvents.addEventListener('change', renderAccount);
// Session ended (logout, revoked or expired): reload to a clean signed-out state.
sessionEvents.addEventListener('end', () => {
  if (started) window.location.reload();
  else showAuth();
});

// Restore an existing session from the refresh cookie, otherwise show sign in.
refresh().then((ok) => (ok ? startApp() : showAuth()));
