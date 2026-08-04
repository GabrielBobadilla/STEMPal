const app = require('./app');
const attachSocketIO = require('./socket/setup');

const { server, io } = attachSocketIO(app);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`STEMPal Server running on port ${PORT}`);
});

module.exports = { app, server, io };
