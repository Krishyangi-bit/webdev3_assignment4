// Notes view: list, create, edit and delete the current user's notes.
import { api } from './api.js';
import { socket } from './socket.js';
import { $, h, toast, formatDate } from './dom.js';

let notes = [];
let selectedId = null; // null while writing a new note
let dirty = false;

const form = () => $('#note-form');

function renderList() {
  const list = $('#notes-list');
  list.replaceChildren(
    ...(notes.length
      ? notes.map((note) =>
          h('li', { class: note._id === selectedId ? 'active' : '', onclick: () => select(note._id) },
            h('span', { class: 'item-title' }, note.title),
            h('span', { class: 'muted small' }, formatDate(note.updatedAt))))
      : [h('li', { class: 'empty-item' }, 'No notes yet')]),
  );
}

function showEditor(note) {
  const f = form();
  f.hidden = false;
  $('#notes-empty').hidden = true;
  f.elements.title.value = note?.title ?? '';
  f.elements.content.value = note?.content ?? '';
  $('#note-meta').textContent = note ? `Last edited ${formatDate(note.updatedAt)}` : 'New note';
  $('#delete-note-btn').hidden = !note;
  dirty = false;
}

function hideEditor() {
  selectedId = null;
  form().hidden = true;
  $('#notes-empty').hidden = false;
}

function select(id) {
  selectedId = id;
  showEditor(notes.find((n) => n._id === id));
  renderList();
}

function startNew() {
  selectedId = null;
  showEditor(null);
  renderList();
  form().elements.title.focus();
}

async function load() {
  notes = await api('/api/notes');
  const selected = notes.find((n) => n._id === selectedId);
  if (selectedId && !selected) hideEditor();
  else if (selected && !dirty) showEditor(selected);
  renderList();
}

async function save(event) {
  event.preventDefault();
  const body = { title: form().elements.title.value, content: form().elements.content.value };
  try {
    const note = selectedId
      ? await api(`/api/notes/${selectedId}`, { method: 'PUT', body })
      : await api('/api/notes', { method: 'POST', body });
    selectedId = note._id;
    dirty = false;
    await load();
    toast('Note saved');
  } catch (err) {
    toast(err.message, { error: true });
  }
}

async function remove() {
  if (!selectedId || !confirm('Delete this note?')) return;
  try {
    await api(`/api/notes/${selectedId}`, { method: 'DELETE' });
    hideEditor();
    await load();
    toast('Note deleted');
  } catch (err) {
    toast(err.message, { error: true });
  }
}

export function initNotes() {
  $('#new-note-btn').addEventListener('click', startNew);
  form().addEventListener('submit', save);
  form().addEventListener('input', () => (dirty = true));
  $('#delete-note-btn').addEventListener('click', remove);

  // Keeps every open tab of this user in sync.
  socket.on('notes:changed', () => load().catch(() => {}));

  return load();
}
