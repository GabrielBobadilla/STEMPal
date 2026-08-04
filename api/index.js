const app = require('../backend/app');
const attachSocketIO = require('../backend/socket/setup');

const { server } = attachSocketIO(app);

module.exports = server;
