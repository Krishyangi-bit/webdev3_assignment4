const User = require('../models/userModel');
const tokens = require('../services/tokenService');
const { appEvents, EVENTS } = require('../events/appEvents');
const { parseCookies, tokenCookieOptions } = require('../utils/cookies');
const { validateSignup, validateLogin } = require('../utils/validate');
const HttpError = require('../utils/httpError');

const REFRESH_COOKIE = 'refreshToken';
const REFRESH_PATH = '/api/auth';

// Issues a fresh access/refresh pair, sets both as httpOnly cookies and
// returns the access token so API clients (Postman, the SPA) can use a header.
function startSession(res, user) {
  const accessToken = tokens.signAccessToken(user);
  const refreshToken = tokens.issueRefreshToken(user);
  res.cookie('token', accessToken, tokenCookieOptions('/', tokens.ttlToMs(accessToken)));
  res.cookie(REFRESH_COOKIE, refreshToken, tokenCookieOptions(REFRESH_PATH, tokens.ttlToMs(refreshToken)));
  return accessToken;
}

function clearSession(res) {
  res.clearCookie('token', { path: '/' });
  res.clearCookie(REFRESH_COOKIE, { path: REFRESH_PATH });
}

async function signup(req, res) {
  const error = validateSignup(req.body);
  if (error) throw new HttpError(400, error);

  const { username, email, password } = req.body;
  if (User.findByEmail(email)) throw new HttpError(409, 'Email is already registered');
  if (User.findByUsername(username)) throw new HttpError(409, 'Username is already taken');

  const user = await User.create({ username, email, password });
  appEvents.publish(EVENTS.USER_REGISTERED, {
    actor: User.toPublic(user),
    message: `${user.username} signed up as ${user.role}`,
  });

  res.status(201).json({
    message: 'User registered',
    id: user._id,
    username: user.username,
    email: user.email,
  });
}

async function login(req, res) {
  const error = validateLogin(req.body);
  if (error) throw new HttpError(400, error);

  const user = await User.verifyCredentials(req.body.email, req.body.password);
  if (!user) throw new HttpError(401, 'Invalid email or password');

  const accessToken = startSession(res, user);
  appEvents.publish(EVENTS.USER_LOGGED_IN, {
    actor: User.toPublic(user),
    message: `${user.username} logged in`,
  });

  res.json({ message: 'Login successful', accessToken, user: User.toPublic(user) });
}

function refresh(req, res) {
  const token = parseCookies(req.headers.cookie)[REFRESH_COOKIE] || req.body?.refreshToken;
  if (!token) throw new HttpError(401, 'No refresh token provided');

  let userId;
  try {
    userId = tokens.consumeRefreshToken(token);
  } catch (err) {
    if (err.name === 'RefreshReuseError') {
      appEvents.publish(EVENTS.TOKEN_REUSE_DETECTED, {
        message: 'Refresh token reuse detected; sessions revoked',
        data: { userId: err.userId },
      });
    }
    clearSession(res);
    throw new HttpError(401, 'Invalid or expired refresh token');
  }

  const user = User.findById(userId);
  if (!user) {
    clearSession(res);
    throw new HttpError(401, 'User no longer exists');
  }

  const accessToken = startSession(res, user);
  res.json({ message: 'Token refreshed', accessToken, user: User.toPublic(user) });
}

function logout(req, res) {
  const token = parseCookies(req.headers.cookie)[REFRESH_COOKIE];
  if (token) {
    tokens.revokeRefreshToken(token);
    const user = User.findById(tokens.decodeSubject(token));
    if (user) {
      appEvents.publish(EVENTS.USER_LOGGED_OUT, {
        actor: User.toPublic(user),
        message: `${user.username} logged out`,
      });
    }
  }
  clearSession(res);
  res.json({ message: 'Logged out' });
}

function logoutAll(req, res) {
  const sessions = tokens.revokeAllForUser(req.user.id);
  clearSession(res);
  appEvents.publish(EVENTS.USER_LOGGED_OUT, {
    actor: req.user,
    message: `${req.user.username} logged out from all devices`,
  });
  res.json({ message: 'Logged out from all devices', sessions });
}

function me(req, res) {
  res.json({ user: req.user });
}

module.exports = { signup, login, refresh, logout, logoutAll, me };
