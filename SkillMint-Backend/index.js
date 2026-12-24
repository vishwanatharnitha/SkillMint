/* Entry for Vercel, which runs the app on request instead of keeping a server
 * open. Everywhere else the app starts from server.js. */
const app = require('./app');

app.locals.ready = require('./db/ready');
module.exports = app;
