const User = require('../models/userModel');
const Note = require('../models/noteModel');
const { revokeAllForUser } = require('../services/tokenService');
const HttpError = require('../utils/httpError');

function loadOtherUser(req) {
  const user = User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  // Prevents an admin from locking themselves out.
  if (user._id === req.user.id) throw new HttpError(400, 'You cannot change your own account here');
  return user;
}

function listUsers(req, res) {
  const users = User.findAll().map((user) => ({
    ...User.toPublic(user),
    notes: Note.findByOwner(user._id).length,
  }));
  res.json(users);
}

function changeRole(req, res) {
  const { role } = req.body || {};
  if (!Object.values(User.ROLES).includes(role)) {
    throw new HttpError(400, `Role must be one of: ${Object.values(User.ROLES).join(', ')}`);
  }
  const user = loadOtherUser(req);
  const updated = User.updateRole(user._id, role);
  res.json({ message: 'Role updated', user: User.toPublic(updated) });
}

function deleteUser(req, res) {
  const user = loadOtherUser(req);
  const notes = Note.removeByOwner(user._id);
  revokeAllForUser(user._id);
  User.remove(user._id);
  res.json({ message: 'User deleted', id: user._id, notesDeleted: notes });
}

function stats(req, res) {
  res.json({ users: User.count(), notes: Note.count() });
}

module.exports = { listUsers, changeRole, deleteUser, stats };
