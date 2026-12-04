// User data access and password handling (bcrypt).
const bcrypt = require('bcrypt');
const config = require('../config/env');
const { collection } = require('../db/store');

const users = collection('users');

const ROLES = Object.freeze({ USER: 'user', ADMIN: 'admin' });

// Used to keep login timing the same whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', config.bcryptRounds);

// Never send the password hash outside this module.
const toPublic = (user) =>
  user && {
    id: user._id,
    username: user.username,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };

const findById = (id) => users.findById(id);
const findByEmail = (email) => users.findOne({ email: email.toLowerCase() });
const findByUsername = (username) => users.findOne({ username });
const findAll = () => users.find();
const count = () => users.count();

async function create({ username, email, password }) {
  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  // The first account becomes the administrator so the platform can be managed.
  const role = users.count() === 0 ? ROLES.ADMIN : ROLES.USER;
  return users.insert({ username, email: email.toLowerCase(), passwordHash, role });
}

async function verifyCredentials(email, password) {
  const user = findByEmail(email);
  const valid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  return user && valid ? user : null;
}

const updateRole = (id, role) => users.updateById(id, { role });
const remove = (id) => users.deleteById(id);

module.exports = {
  ROLES,
  toPublic,
  findById,
  findByEmail,
  findByUsername,
  findAll,
  count,
  create,
  verifyCredentials,
  updateRole,
  remove,
};
