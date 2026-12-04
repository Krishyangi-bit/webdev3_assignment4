// Small helpers for reading and writing cookies without extra dependencies.
const config = require('../config/env');

function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) cookies[name] = decodeURIComponent(value);
  }
  return cookies;
}

// Cookies holding tokens are never readable from JavaScript (httpOnly)
// and are not sent on cross-site requests (sameSite strict).
const tokenCookieOptions = (cookiePath, maxAgeMs) => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: config.isProduction,
  path: cookiePath,
  maxAge: maxAgeMs,
});

module.exports = { parseCookies, tokenCookieOptions };
