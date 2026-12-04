// Listeners that react to application events.
const { appEvents, EVENTS } = require('./appEvents');
const { collection } = require('../db/store');

const activity = collection('activity');
const MAX_ACTIVITY = 200;

function registerEventListeners() {
  // 1. Console audit log.
  appEvents.on(EVENTS.ACTIVITY, (entry) => {
    console.log(`[event] ${entry.type.padEnd(16)} ${entry.message}`);
  });

  // 2. Persist an activity history that admins can review.
  appEvents.on(EVENTS.ACTIVITY, (entry) => {
    activity.insert(entry);
    activity.keepLatest(MAX_ACTIVITY);
  });

  // 3. Security alert for refresh token reuse.
  appEvents.on(EVENTS.TOKEN_REUSE_DETECTED, ({ userId }) => {
    console.warn(`[security] refresh token reuse for user ${userId}; all sessions revoked`);
  });

  // 4. Chat transcript on the server console.
  appEvents.on(EVENTS.CHAT_MESSAGE, ({ room, user, text }) => {
    console.log(`[${room}] ${user.username}: ${text}`);
  });
}

const recentActivity = (limit = 50) => activity.find().slice(-limit).reverse();

module.exports = { registerEventListeners, recentActivity };
