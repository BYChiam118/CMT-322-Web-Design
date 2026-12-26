const auth = require('../services/authService');
const { generateToken } = require('../middleware/session');
const { endSession } = require('../middleware/auth');

// A brand new session ID at sign-in stops session fixation
function startSession(req, user) {
  return new Promise((resolve, reject) => req.session.regenerate(err => {
    if (err) return reject(err);
    req.session.userId = user.id;
    req.session.loginAt = Date.now();
    req.session.save(e => (e ? reject(e) : resolve()));
  }));
}

module.exports = db => ({
  csrfToken: (req, res) => res.json({ token: generateToken(req) }),
  async register(req, res) {
    const user = await auth.register(db, req.valid);
    await startSession(req, user);
    res.status(201).json({ user: auth.publicUser(user) });
  },
  async login(req, res) {
    const user = await auth.login(db, req.valid);
    await startSession(req, user);
    res.json({ user: auth.publicUser(user) });
  },
  async logout(req, res) {
    await endSession(req);
    res.clearCookie('ml.sid').json({ ok: true });
  },
  me: (req, res) => res.json({ user: req.user ? auth.publicUser(req.user) : null })
});
