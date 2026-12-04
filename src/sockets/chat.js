// Chat event handlers for one connected socket.
const crypto = require('crypto');
const { ROLES } = require('../models/userModel');
const { appEvents, EVENTS } = require('../events/appEvents');

// Chat rooms; `roles` restricts who may join (RBAC applied to sockets).
const ROOMS = Object.freeze({
  general: { roles: null },
  random: { roles: null },
  staff: { roles: [ROLES.ADMIN] },
});

const HISTORY_SIZE = 50;
const MAX_MESSAGE_LENGTH = 500;
const MIN_INTERVAL_MS = 300;

// Recent messages per room, kept in memory so new joiners see context.
const history = Object.fromEntries(Object.keys(ROOMS).map((room) => [room, []]));

const roomKey = (room) => `chat:${room}`;
const canJoin = (user, room) => ROOMS[room] && (!ROOMS[room].roles || ROOMS[room].roles.includes(user.role));

function availableRooms(user) {
  return Object.keys(ROOMS).filter((room) => canJoin(user, room));
}

async function broadcastPresence(io, room) {
  const sockets = await io.in(roomKey(room)).fetchSockets();
  const names = [...new Set(sockets.map((s) => s.data.user.username))].sort();
  io.to(roomKey(room)).emit('room:users', { room, users: names });
}

function registerChatHandlers(io, socket) {
  const { user } = socket.data;
  let lastMessageAt = 0;

  const leaveCurrentRoom = () => {
    const room = socket.data.room;
    if (!room) return;
    socket.leave(roomKey(room));
    socket.data.room = null;
    socket.to(roomKey(room)).emit('chat:system', { room, text: `${user.username} left`, at: new Date().toISOString() });
    broadcastPresence(io, room);
  };

  socket.emit('rooms', availableRooms(user));

  socket.on('room:join', (room, ack = () => {}) => {
    if (!canJoin(user, room)) return ack({ ok: false, error: 'You are not allowed to join this room' });
    if (socket.data.room === room) return ack({ ok: true, room, history: history[room] });

    leaveCurrentRoom();
    socket.join(roomKey(room));
    socket.data.room = room;
    console.log(`${socket.id} joined room ${room}`);

    appEvents.emit(EVENTS.CHAT_JOINED, { actor: user, room });
    socket.to(roomKey(room)).emit('chat:system', { room, text: `${user.username} joined`, at: new Date().toISOString() });
    broadcastPresence(io, room);
    ack({ ok: true, room, history: history[room] });
  });

  socket.on('chat:message', (text, ack = () => {}) => {
    const room = socket.data.room;
    if (!room) return ack({ ok: false, error: 'Join a room first' });
    if (typeof text !== 'string' || !text.trim()) return ack({ ok: false, error: 'Message is empty' });
    if (text.length > MAX_MESSAGE_LENGTH) return ack({ ok: false, error: `Max ${MAX_MESSAGE_LENGTH} characters` });

    const now = Date.now();
    if (now - lastMessageAt < MIN_INTERVAL_MS) return ack({ ok: false, error: 'You are sending messages too fast' });
    lastMessageAt = now;

    const message = {
      id: crypto.randomUUID(),
      room,
      user: { id: user.id, username: user.username, role: user.role },
      text: text.trim(),
      at: new Date(now).toISOString(),
    };
    history[room].push(message);
    if (history[room].length > HISTORY_SIZE) history[room].shift();

    io.to(roomKey(room)).emit('chat:message', message);
    appEvents.emit(EVENTS.CHAT_MESSAGE, message);
    ack({ ok: true });
  });

  socket.on('chat:typing', (isTyping) => {
    if (!socket.data.room) return;
    socket.to(roomKey(socket.data.room)).emit('chat:typing', { username: user.username, isTyping: Boolean(isTyping) });
  });

  socket.on('disconnect', (reason) => {
    console.log(`User disconnected: ${socket.id} (${reason})`);
    leaveCurrentRoom();
  });
}

module.exports = registerChatHandlers;
