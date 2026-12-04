const User = require('../models/userModel');
const Note = require('../models/noteModel');
const { revokeAllForUser } = require('../services/tokenService');
const { appEvents, EVENTS } = require('../events/appEvents');
const { recentActivity } = require('../events/listeners');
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

  appEvents.publish(EVENTS.USER_ROLE_CHANGED, {
    actor: req.user,
    message: `${req.user.username} changed ${user.username}'s role to ${role}`,
    data: { userId: user._id, role },
  });
  res.json({ message: 'Role updated', user: User.toPublic(updated) });
}

function deleteUser(req, res) {
  const user = loadOtherUser(req);
  const notes = Note.removeByOwner(user._id);
  revokeAllForUser(user._id);
  User.remove(user._id);

  appEvents.publish(EVENTS.USER_DELETED, {
    actor: req.user,
    message: `${req.user.username} deleted user ${user.username}`,
    data: { userId: user._id },
  });
  res.json({ message: 'User deleted', id: user._id, notesDeleted: notes });
}

function stats(req, res) {
  res.json({ users: User.count(), notes: Note.count() });
}

function activity(req, res) {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  res.json(recentActivity(limit));
}

module.exports = { listUsers, changeRole, deleteUser, stats, activity };
