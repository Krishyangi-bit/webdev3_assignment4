// Single shared Socket.IO connection, authenticated with the current access token.
import { getToken, refresh, sessionEvents } from './api.js';

const statusEl = () => document.getElementById('socket-status');

function setStatus(text, online) {
  statusEl().textContent = text;
  statusEl().classList.toggle('online', online);
}

export const socket = window.io({
  autoConnect: false,
  // Called on every (re)connection, so a refreshed token is always used.
  auth: (cb) => cb({ token: getToken() }),
});

socket.on('connect', () => setStatus('Connected', true));

socket.on('disconnect', (reason) => {
  setStatus('Disconnected', false);
  // The server closed the connection on purpose (e.g. role changed): reconnect with fresh credentials.
  if (reason === 'io server disconnect') reconnectWithFreshToken();
});

socket.on('connect_error', (err) => {
  setStatus('Connection failed', false);
  if (err.message.startsWith('Unauthorized')) reconnectWithFreshToken();
});

socket.on('session:changed', () => setStatus('Session updated, reconnecting...', false));

let reconnecting = false;
async function reconnectWithFreshToken() {
  if (reconnecting) return;
  reconnecting = true;
  const ok = await refresh();
  reconnecting = false;
  if (ok) socket.connect();
}

sessionEvents.addEventListener('end', () => socket.disconnect());
