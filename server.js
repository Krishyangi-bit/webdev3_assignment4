// Entry point: HTTP server (Express) + WebSocket server (Socket.IO) on one port.
const http = require('http');
const config = require('./src/config/env');
const app = require('./src/app');
const initSockets = require('./src/sockets');
const { registerEventListeners } = require('./src/events/listeners');

registerEventListeners();

const server = http.createServer(app);
initSockets(server);

server.listen(config.port, () => {
  console.log(`[server] listening on http://localhost:${config.port}`);
});
