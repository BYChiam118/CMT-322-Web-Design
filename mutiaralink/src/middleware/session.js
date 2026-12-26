const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const { csrfSync } = require('csrf-sync');

// The browser only holds a random session ID; everything else stays in the database
function sessionMiddleware(db, config) {
  return session({
    store: new PgStore({
      pool: { query: (text, params) => db.query(text, params), on() {} },
      pruneSessionInterval: config.pruneSessions === false ? false : 15 * 60
    }),
    name: 'ml.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true, // each request restarts the idle timer
    cookie: { httpOnly: true, secure: config.production, sameSite: 'lax', maxAge: config.idleTimeoutMs }
  });
}

// Every POST, PATCH and DELETE must carry the token in the x-csrf-token header
const { csrfSynchronisedProtection, generateToken } = csrfSync({ size: 32 });

module.exports = { sessionMiddleware, csrfProtection: csrfSynchronisedProtection, generateToken };
