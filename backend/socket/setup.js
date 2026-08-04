const http = require('http');
const { Server } = require('socket.io');
const setupSocketHandlers = require('./handlers');

const attachSocketIO = (app) => {
  const server = http.createServer(app);
  const io = new Server(server, {
    path: '/socket.io',
    cors: { origin: process.env.FRONTEND_URL || true, credentials: true },
  });
  setupSocketHandlers(io);
  return { server, io };
};

module.exports = attachSocketIO;
