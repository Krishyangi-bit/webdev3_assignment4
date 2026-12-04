// Minimal document database persisted to a JSON file.
// Data is kept in memory and written to disk atomically after every change,
// so it survives restarts without needing an external database server.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config/env');

const COLLECTIONS = ['users', 'notes', 'refreshTokens', 'activity'];

let data = null;

function load() {
  if (data) return data;
  data = Object.fromEntries(COLLECTIONS.map((name) => [name, []]));
  if (fs.existsSync(config.dbFile)) {
    const saved = JSON.parse(fs.readFileSync(config.dbFile, 'utf8'));
    for (const name of COLLECTIONS) data[name] = saved[name] || [];
  }
  return data;
}

function persist() {
  fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
  const tmp = `${config.dbFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, config.dbFile);
}

// 24-character hex id, same shape as a MongoDB ObjectId.
const newId = () => crypto.randomBytes(12).toString('hex');

const matches = (doc, query) => Object.entries(query).every(([key, value]) => doc[key] === value);
const clone = (doc) => (doc ? structuredClone(doc) : null);

function collection(name) {
  if (!COLLECTIONS.includes(name)) throw new Error(`Unknown collection: ${name}`);
  const docs = () => load()[name];

  return {
    find(query = {}) {
      return docs().filter((d) => matches(d, query)).map(clone);
    },
    findOne(query) {
      return clone(docs().find((d) => matches(d, query)));
    },
    findById(id) {
      return this.findOne({ _id: id });
    },
    count(query = {}) {
      return docs().filter((d) => matches(d, query)).length;
    },
    insert(fields) {
      const now = new Date().toISOString();
      const doc = { _id: newId(), ...fields, createdAt: now, updatedAt: now };
      docs().push(doc);
      persist();
      return clone(doc);
    },
    updateById(id, changes) {
      const doc = docs().find((d) => d._id === id);
      if (!doc) return null;
      Object.assign(doc, changes, { updatedAt: new Date().toISOString() });
      persist();
      return clone(doc);
    },
    deleteWhere(query) {
      const list = docs();
      const kept = list.filter((d) => !matches(d, query));
      const removed = list.length - kept.length;
      if (removed) {
        load()[name] = kept;
        persist();
      }
      return removed;
    },
    deleteById(id) {
      return this.deleteWhere({ _id: id }) > 0;
    },
    // Drops the oldest documents so at most `max` remain (for capped logs).
    keepLatest(max) {
      const list = docs();
      if (list.length <= max) return;
      load()[name] = list.slice(-max);
      persist();
    },
  };
}

module.exports = { collection };
