// Input validation helpers. Each returns an error message or null.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;

const isString = (value) => typeof value === 'string';

function validateSignup({ username, email, password } = {}) {
  if (!isString(username) || !USERNAME_RE.test(username)) {
    return 'Username must be 3-30 characters: letters, numbers or underscore';
  }
  if (!isString(email) || !EMAIL_RE.test(email)) return 'A valid email is required';
  if (!isString(password) || password.length < 6 || password.length > 72) {
    return 'Password must be 6-72 characters';
  }
  return null;
}

function validateLogin({ email, password } = {}) {
  if (!isString(email) || !isString(password) || !email || !password) {
    return 'Email and password are required';
  }
  return null;
}

function validateNote({ title, content } = {}, { partial = false } = {}) {
  if (!partial || title !== undefined) {
    if (!isString(title) || !title.trim()) return 'Title is required';
    if (title.length > 120) return 'Title must be at most 120 characters';
  }
  if (content !== undefined && !isString(content)) return 'Content must be text';
  if (isString(content) && content.length > 10000) return 'Content must be at most 10000 characters';
  if (partial && title === undefined && content === undefined) return 'Nothing to update';
  return null;
}

module.exports = { validateSignup, validateLogin, validateNote };
