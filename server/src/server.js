import { createServer } from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';

const server = createServer(app);
// Socket.IO attaches to `server` here in Phase 7 (see src/sockets/).

server.listen(env.port, () => {
  console.log(`API listening on http://localhost:${env.port}`);
});
