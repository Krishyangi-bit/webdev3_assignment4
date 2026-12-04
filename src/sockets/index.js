// Socket.IO server: authenticated real-time chat plus live pushes of app events.
const { Server } = require('socket.io');
const { verifyAccessToken } = require('../services/tokenService');
const User = require('../models/userModel');
const { appEvents, EVENTS } = require('../events/appEvents');
const { parseCookies } = require('../utils/cookies');
const registerChatHandlers = require('./chat');

const userRoom = (userId) => `user:${userId}`;
const ADMIN_ROOM = 'admins';

// Handshake middleware: a socket is only accepted with a valid access token,
// passed as `auth.token` by the client or read from the httpOnly cookie.
function authenticateSocket(socket, next) {
  const token = socket.handshake.auth?.token || parseCookies(socket.handshake.headers.cookie).token;
  if (!token) return next(new Error('Unauthorized: no token provided'));
  try {
    const payload = verifyAccessToken(token);
    const user = User.findById(payload.sub);
    if (!user) return next(new Error('Unauthorized: user no longer exists'));
    socket.data.user = User.toPublic(user);
    next();
  } catch {
    next(new Error('Unauthorized: invalid or expired token'));
  }
}

// Forwards events from the EventEmitter bus to the right sockets.
function bridgeAppEvents(io) {
  appEvents.on(EVENTS.ACTIVITY, (entry) => io.to(ADMIN_ROOM).emit('activity', entry));

  for (const type of [EVENTS.NOTE_CREATED, EVENTS.NOTE_UPDATED, EVENTS.NOTE_DELETED]) {
    appEvents.on(type, ({ note }) => io.to(userRoom(note.owner)).emit('notes:changed', { type, note }));
  }

  // Role changes and deletions invalidate what the user's sockets know about them,
  // so they are told and disconnected; the client re-authenticates.
  for (const type of [EVENTS.USER_ROLE_CHANGED, EVENTS.USER_DELETED]) {
    appEvents.on(type, ({ userId }) => {
      io.to(userRoom(userId)).emit('session:changed', { type });
      io.in(userRoom(userId)).disconnectSockets(true);
    });
  }
}

function initSockets(httpServer) {
  const io = new Server(httpServer);

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    const { user } = socket.data;
    console.log(`User connected: ${socket.id} (${user.username})`);

    socket.join(userRoom(user.id));
    if (user.role === User.ROLES.ADMIN) socket.join(ADMIN_ROOM);

    registerChatHandlers(io, socket);
  });

  bridgeAppEvents(io);
  return io;
}

module.exports = initSockets;
