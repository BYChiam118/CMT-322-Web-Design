const path = require('path');
const express = require('express');
const { securityHeaders, forceHttps } = require('./middleware/security');
const { sessionMiddleware, csrfProtection } = require('./middleware/session');
const { loadUser } = require('./middleware/auth');
const { errorHandler } = require('./middleware/errors');

function createApp(db, config) {
  const app = express();
  if (config.production) app.set('trust proxy', 1); // Render ends HTTPS before the app

  app.use(forceHttps(config));
  app.use(securityHeaders(config));

  const session = sessionMiddleware(db, config);
  const user = loadUser(db, config);

  app.use('/api',
    express.json({ limit: '32kb' }),
    session,
    csrfProtection,
    user,
    (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); },
    require('./routes/api')(db, config));

  app.get('/favicon.ico', (req, res) => res.status(204).end());
  app.use(require('./routes/pages')(session, user));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
