// API client and session handling.
// The access token lives only in memory. The refresh token is an httpOnly cookie
// the browser sends to /api/auth/refresh, so it is never visible to scripts.

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

let accessToken = null;
let refreshTimer = null;
let refreshInFlight = null;

export const session = { user: null };
// Fires 'change' when the user (or their role) changes and 'end' when the session is gone.
export const sessionEvents = new EventTarget();

export const getToken = () => accessToken;

function tokenExpiry(token) {
  const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  return payload.exp * 1000;
}

function setSession(data) {
  accessToken = data.accessToken;
  session.user = data.user;
  // Refresh a minute before the access token expires.
  clearTimeout(refreshTimer);
  const delay = Math.max(tokenExpiry(accessToken) - Date.now() - 60_000, 5_000);
  refreshTimer = setTimeout(refresh, delay);
  sessionEvents.dispatchEvent(new Event('change'));
}

function endSession() {
  accessToken = null;
  session.user = null;
  clearTimeout(refreshTimer);
  sessionEvents.dispatchEvent(new Event('end'));
}

async function send(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(path, {
    method,
    headers,
    credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

// Gets a new access token using the refresh cookie. Concurrent callers share one request.
// A rejected refresh token means the session is over.
export function refresh() {
  refreshInFlight ??= send('/api/auth/refresh', { method: 'POST' })
    .then(({ res, data }) => {
      if (!res.ok) {
        endSession();
        return false;
      }
      setSession(data);
      return true;
    })
    .catch(() => false)
    .finally(() => (refreshInFlight = null));
  return refreshInFlight;
}

// Authenticated request; on an expired token it refreshes once and retries.
export async function api(path, options = {}) {
  let { res, data } = await send(path, options);
  if (res.status === 401 && !path.startsWith('/api/auth/') && (await refresh())) {
    ({ res, data } = await send(path, options));
  }
  if (!res.ok) throw new ApiError(data.message || res.statusText, res.status);
  return data;
}

export async function login(email, password) {
  const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
  setSession(data);
  return data.user;
}

export const signup = (username, email, password) =>
  api('/api/auth/signup', { method: 'POST', body: { username, email, password } });

export async function logout() {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  endSession();
}
