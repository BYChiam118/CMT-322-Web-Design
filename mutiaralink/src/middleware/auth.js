const users = require('../repositories/users');
const { HttpError } = require('../utils/errors');

const endSession = req => new Promise(resolve => req.session.destroy(() => resolve()));

// Loads the signed-in user on every request, so a disabled account loses access at once
const loadUser = (db, config) => async (req, res, next) => {
  req.user = null;
  const { userId, loginAt } = req.session;
  if (userId) {
    const user = await users.findById(db, userId);
    if (!user || !user.is_active || Date.now() - loginAt > config.absoluteTimeoutMs) {
      await endSession(req);
      req.session = null;
      res.clearCookie('ml.sid');
      return next(new HttpError(401, 'Your session has ended. Sign in again.'));
    }
    req.user = user;
  }
  next();
};

const requireLogin = (req, res, next) =>
  next(req.user ? undefined : new HttpError(401, 'Sign in to continue.'));

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, 'Sign in to continue.'));
  if (!roles.includes(req.user.role)) return next(new HttpError(403, 'Your account cannot do that.'));
  next();
};

module.exports = { loadUser, requireLogin, requireRole, endSession };
