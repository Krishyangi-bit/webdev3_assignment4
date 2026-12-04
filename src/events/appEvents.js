// Application-wide event bus built on Node's EventEmitter.
// Controllers only announce *what happened*; listeners decide what to do about it
// (log it, store it, push it to sockets) without the controllers knowing.
const { EventEmitter } = require('events');

const EVENTS = Object.freeze({
  USER_REGISTERED: 'user:registered',
  USER_LOGGED_IN: 'user:loggedIn',
  USER_LOGGED_OUT: 'user:loggedOut',
  USER_ROLE_CHANGED: 'user:roleChanged',
  USER_DELETED: 'user:deleted',
  TOKEN_REUSE_DETECTED: 'auth:tokenReuse',
  NOTE_CREATED: 'note:created',
  NOTE_UPDATED: 'note:updated',
  NOTE_DELETED: 'note:deleted',
  CHAT_JOINED: 'chat:joined',
  CHAT_MESSAGE: 'chat:message',
  // Emitted for every event above, in a common shape, for generic listeners.
  ACTIVITY: 'activity',
});

class AppEvents extends EventEmitter {
  // Emits the specific event and a normalized ACTIVITY entry.
  publish(type, { actor = null, message, data = {} }) {
    this.emit(type, { actor, ...data });
    this.emit(EVENTS.ACTIVITY, {
      type,
      actor: actor && { id: actor.id, username: actor.username },
      message,
      at: new Date().toISOString(),
    });
  }
}

const appEvents = new AppEvents();

module.exports = { appEvents, EVENTS };
