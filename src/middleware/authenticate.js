// Protects routes: requires a valid access token, either as
// "Authorization: Bearer <token>" or in the httpOnly "token" cookie.
const { verifyAccessToken } = require('../services/tokenService');
const User = require('../models/userModel');
const { parseCookies } = require('../utils/cookies');
const HttpError = require('../utils/httpError');

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return parseCookies(req.headers.cookie).token || null;
}

function authenticate(req, res, next) {
  const token = extractToken(req);
  if (!token) throw new HttpError(403, 'No token provided');

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid token';
    throw new HttpError(401, message);
  }

  // Load the user so that deleted accounts and role changes take effect immediately.
  const user = User.findById(payload.sub);
  if (!user) throw new HttpError(401, 'User no longer exists');

  req.user = User.toPublic(user);
  next();
}

module.exports = authenticate;
