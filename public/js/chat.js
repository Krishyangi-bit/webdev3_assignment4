// Chat view: rooms, live messages, typing indicator and online users.
import { session } from './api.js';
import { socket } from './socket.js';
import { $, h, toast, formatTime } from './dom.js';

const DEFAULT_ROOM = 'general';
const TYPING_IDLE_MS = 1500;

let rooms = [];
let currentRoom = null;
const typingUsers = new Set();
let typingTimer = null;

const messagesEl = () => $('#messages');

function scrollToBottom() {
  const el = messagesEl();
  el.scrollTop = el.scrollHeight;
}

function messageItem(message) {
  const own = message.user.id === session.user?.id;
  return h('li', { class: 'message' },
    h('div', { class: 'meta' },
      h('span', { class: 'author' }, own ? `${message.user.username} (you)` : message.user.username),
      message.user.role === 'admin' && h('span', { class: 'tag admin' }, 'admin'),
      h('time', { class: 'muted small' }, formatTime(message.at))),
    h('div', { class: 'text' }, message.text));
}

const systemItem = (text) => h('li', { class: 'message system' }, text);
const placeholderItem = () => h('li', { class: 'message system placeholder' }, 'No messages yet. Say hello.');

function appendToChat(item) {
  $('.placeholder', messagesEl())?.remove();
  messagesEl().append(item);
  scrollToBottom();
}

function renderRooms() {
  $('#room-list').replaceChildren(
    ...rooms.map((room) =>
      h('li', { class: room === currentRoom ? 'active' : '', onclick: () => joinRoom(room) }, `# ${room}`)),
  );
}

function renderTyping() {
  const names = [...typingUsers];
  $('#typing').textContent = names.length
    ? `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} typing...`
    : '';
}

async function joinRoom(room, { quiet = false } = {}) {
  const res = await socket.emitWithAck('room:join', room);
  if (!res.ok) {
    if (!quiet) toast(res.error, { error: true });
    return false;
  }

  currentRoom = room;
  typingUsers.clear();
  renderTyping();
  renderRooms();
  $('#room-title').textContent = `# ${room}`;
  messagesEl().replaceChildren(
    ...(res.history.length ? res.history.map(messageItem) : [placeholderItem()]),
  );
  scrollToBottom();
  return true;
}

async function sendMessage(event) {
  event.preventDefault();
  const input = event.target.elements.message;
  const text = input.value.trim();
  if (!text) return;

  const res = await socket.emitWithAck('chat:message', text);
  if (!res.ok) return toast(res.error, { error: true });
  input.value = '';
  socket.emit('chat:typing', false);
}

function onInput() {
  socket.emit('chat:typing', true);
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => socket.emit('chat:typing', false), TYPING_IDLE_MS);
}

export function initChat() {
  socket.on('rooms', (available) => {
    rooms = available;
    if (!rooms.includes(currentRoom)) currentRoom = null;
    renderRooms();
  });

  // Join (or re-join after a reconnect) as soon as the socket is up. If the previous
  // room is no longer allowed (e.g. admin role removed), fall back to the default room.
  socket.on('connect', async () => {
    const room = currentRoom || DEFAULT_ROOM;
    currentRoom = null;
    if (!(await joinRoom(room, { quiet: true }))) joinRoom(DEFAULT_ROOM);
  });

  socket.on('chat:message', (message) => {
    if (message.room !== currentRoom) return;
    typingUsers.delete(message.user.username);
    renderTyping();
    appendToChat(messageItem(message));
  });

  socket.on('chat:system', ({ room, text }) => {
    if (room !== currentRoom) return;
    appendToChat(systemItem(text));
  });

  socket.on('chat:typing', ({ username, isTyping }) => {
    if (isTyping) typingUsers.add(username);
    else typingUsers.delete(username);
    renderTyping();
  });

  socket.on('room:users', ({ room, users }) => {
    if (room !== currentRoom) return;
    $('#online-list').replaceChildren(...users.map((name) => h('li', {}, name)));
  });

  $('#chat-form').addEventListener('submit', sendMessage);
  $('#chat-form').elements.message.addEventListener('input', onInput);
}
