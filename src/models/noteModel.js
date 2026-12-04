// Note data access. Every note belongs to exactly one user (owner).
const { collection } = require('../db/store');

const notes = collection('notes');

const newestFirst = (a, b) => b.updatedAt.localeCompare(a.updatedAt);

const findByOwner = (owner) => notes.find({ owner }).sort(newestFirst);
const findAll = () => notes.find().sort(newestFirst);
const findById = (id) => notes.findById(id);
const count = () => notes.count();

const create = ({ title, content = '', owner }) =>
  notes.insert({ title: title.trim(), content, owner });

function update(id, { title, content }) {
  const changes = {};
  if (title !== undefined) changes.title = title.trim();
  if (content !== undefined) changes.content = content;
  return notes.updateById(id, changes);
}

const remove = (id) => notes.deleteById(id);
const removeByOwner = (owner) => notes.deleteWhere({ owner });

module.exports = { findByOwner, findAll, findById, count, create, update, remove, removeByOwner };
