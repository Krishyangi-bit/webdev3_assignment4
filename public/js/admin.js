// Admin view (RBAC: only rendered for admins, and every endpoint is admin-only on the server).
import { api, session } from './api.js';
import { socket } from './socket.js';
import { $, h, toast, formatDate, formatTime } from './dom.js';

const MAX_ACTIVITY_ITEMS = 100;
let reloadTimer = null;

function activityItem(entry) {
  return h('li', {},
    h('time', {}, formatTime(entry.at)),
    h('span', { class: 'type' }, entry.type),
    h('span', {}, entry.message));
}

async function changeRole(user, role, select) {
  try {
    await api(`/api/admin/users/${user.id}/role`, { method: 'PATCH', body: { role } });
    toast(`${user.username} is now ${role}`);
  } catch (err) {
    select.value = user.role;
    toast(err.message, { error: true });
  }
}

async function deleteUser(user) {
  if (!confirm(`Delete ${user.username} and all of their notes?`)) return;
  try {
    await api(`/api/admin/users/${user.id}`, { method: 'DELETE' });
    toast(`${user.username} deleted`);
  } catch (err) {
    toast(err.message, { error: true });
  }
}

function userRow(user) {
  const isSelf = user.id === session.user.id;
  const select = h('select', { disabled: isSelf, onchange: (e) => changeRole(user, e.target.value, e.target) },
    h('option', { value: 'user', selected: user.role === 'user' }, 'user'),
    h('option', { value: 'admin', selected: user.role === 'admin' }, 'admin'));

  return h('tr', {},
    h('td', {}, isSelf ? `${user.username} (you)` : user.username),
    h('td', {}, user.email),
    h('td', {}, select),
    h('td', {}, String(user.notes)),
    h('td', { class: 'muted' }, formatDate(user.createdAt)),
    h('td', {}, !isSelf && h('button', { class: 'btn btn-danger', type: 'button', onclick: () => deleteUser(user) }, 'Delete')));
}

export async function loadAdmin() {
  if (session.user?.role !== 'admin') return;
  const [stats, users, activity] = await Promise.all([
    api('/api/admin/stats'),
    api('/api/admin/users'),
    api('/api/admin/activity'),
  ]);
  $('#stat-users').textContent = stats.users;
  $('#stat-notes').textContent = stats.notes;
  $('#users-table').replaceChildren(...users.map(userRow));
  $('#activity-list').replaceChildren(...activity.map(activityItem));
}

export function initAdmin() {
  // Live feed: events from the server's EventEmitter arrive over Socket.IO.
  socket.on('activity', (entry) => {
    const list = $('#activity-list');
    list.prepend(activityItem(entry));
    while (list.children.length > MAX_ACTIVITY_ITEMS) list.lastChild.remove();

    // Counts and the user table may have changed; reload once things settle.
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => loadAdmin().catch(() => {}), 400);
  });
}
