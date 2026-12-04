// Entry point: creates the HTTP server and starts listening.
const http = require('http');
const config = require('./src/config/env');
const app = require('./src/app');

const server = http.createServer(app);

server.listen(config.port, () => {
  console.log(`[server] listening on http://localhost:${config.port}`);
});
