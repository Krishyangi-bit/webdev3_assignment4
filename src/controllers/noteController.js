const Note = require('../models/noteModel');
const { ROLES } = require('../models/userModel');
const { appEvents, EVENTS } = require('../events/appEvents');
const { validateNote } = require('../utils/validate');
const HttpError = require('../utils/httpError');

// Loads a note the current user is allowed to touch: their own, or any note for admins.
// Other users' notes answer 404 so their existence is not revealed.
function loadAccessibleNote(req) {
  const note = Note.findById(req.params.id);
  const allowed = note && (note.owner === req.user.id || req.user.role === ROLES.ADMIN);
  if (!allowed) throw new HttpError(404, 'Note not found');
  return note;
}

function announce(type, req, note, verb) {
  appEvents.publish(type, {
    actor: req.user,
    message: `${req.user.username} ${verb} note "${note.title}"`,
    data: { note },
  });
}

function list(req, res) {
  res.json(Note.findByOwner(req.user.id));
}

function getOne(req, res) {
  res.json(loadAccessibleNote(req));
}

function create(req, res) {
  const error = validateNote(req.body);
  if (error) throw new HttpError(400, error);

  const note = Note.create({ title: req.body.title, content: req.body.content, owner: req.user.id });
  announce(EVENTS.NOTE_CREATED, req, note, 'created');
  res.status(201).json(note);
}

function update(req, res) {
  const existing = loadAccessibleNote(req);
  const error = validateNote(req.body, { partial: true });
  if (error) throw new HttpError(400, error);

  const note = Note.update(existing._id, req.body);
  announce(EVENTS.NOTE_UPDATED, req, note, 'updated');
  res.json(note);
}

function remove(req, res) {
  const note = loadAccessibleNote(req);
  Note.remove(note._id);
  announce(EVENTS.NOTE_DELETED, req, note, 'deleted');
  res.json({ message: 'Note deleted', id: note._id });
}

module.exports = { list, getOne, create, update, remove };
