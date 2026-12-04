// JWT handling.
//  - Access token: short lived, sent with every API request, carries id + role.
//  - Refresh token: long lived, only used to get a new access token. Each one has
//    a unique id (jti) stored in the database so it can be rotated and revoked.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { collection } = require('../db/store');

const refreshTokens = collection('refreshTokens');

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

function signAccessToken(user) {
  return jwt.sign(
    { sub: user._id, username: user.username, role: user.role },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessTtl },
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.jwt.accessSecret);
}

function issueRefreshToken(user) {
  const jti = crypto.randomUUID();
  const token = jwt.sign({ sub: user._id, jti }, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshTtl,
  });
  const { exp } = jwt.decode(token);
  // Only a hash is stored, so a leaked database cannot be used to mint sessions.
  refreshTokens.insert({
    jti,
    userId: user._id,
    tokenHash: sha256(token),
    expiresAt: new Date(exp * 1000).toISOString(),
  });
  return token;
}

// Validates a refresh token and consumes it (rotation). Returns the user id.
// Presenting a token that was already used means it was probably stolen,
// so every session of that user is revoked.
function consumeRefreshToken(token) {
  const payload = jwt.verify(token, config.jwt.refreshSecret);
  const stored = refreshTokens.findOne({ jti: payload.jti });

  if (!stored || stored.tokenHash !== sha256(token)) {
    revokeAllForUser(payload.sub);
    const error = new Error('Refresh token reuse detected');
    error.name = 'RefreshReuseError';
    error.userId = payload.sub;
    throw error;
  }

  refreshTokens.deleteById(stored._id);
  return payload.sub;
}

function revokeRefreshToken(token) {
  const payload = jwt.decode(token);
  if (payload?.jti) refreshTokens.deleteWhere({ jti: payload.jti });
}

// Reads the user id from a token without trusting it for authorization.
const decodeSubject = (token) => jwt.decode(token)?.sub ?? null;

function revokeAllForUser(userId) {
  return refreshTokens.deleteWhere({ userId });
}

const ttlToMs = (token) => {
  const { iat, exp } = jwt.decode(token);
  return (exp - iat) * 1000;
};

module.exports = {
  signAccessToken,
  verifyAccessToken,
  issueRefreshToken,
  consumeRefreshToken,
  revokeRefreshToken,
  revokeAllForUser,
  decodeSubject,
  ttlToMs,
};
