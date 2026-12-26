// URL -> rate limit -> role check -> validation -> controller
const express = require('express');
const schema = require('../validators');
const { validate, numericId } = require('../middleware/validate');
const { requireLogin, requireRole } = require('../middleware/auth');
const { limiter } = require('../middleware/security');
const { photoUpload } = require('../middleware/upload');
const { TEAM, VIEWERS } = require('../utils/constants');

module.exports = (db, config) => {
  const router = express.Router();
  const auth = require('../controllers/authController')(db);
  const notices = require('../controllers/noticeController')(db);
  const closures = require('../controllers/closureController')(db);
  const feedback = require('../controllers/feedbackController')(db, config);
  const reports = require('../controllers/reportController')(db);
  const admin = require('../controllers/adminController')(db);

  const { limits } = config;
  const trackLimit = limiter(limits.track);
  router.param('id', numericId);

  router.get('/csrf-token', auth.csrfToken);
  router.post('/auth/register', limiter(limits.register), validate(schema.register), auth.register);
  router.post('/auth/login', limiter(limits.login, { skipSuccessfulRequests: true }), validate(schema.login), auth.login);
  router.post('/auth/logout', requireLogin, auth.logout);
  router.get('/auth/me', auth.me);

  router.get('/notices', validate(schema.noticeQuery, 'query'), notices.list);
  router.get('/notices/:id', notices.get);
  router.post('/notices', requireRole(...TEAM), validate(schema.notice), notices.create);
  router.patch('/notices/:id', requireRole(...TEAM), validate(schema.notice), notices.update);
  router.delete('/notices/:id', requireRole('admin'), notices.remove);
  router.get('/closures', closures.list);
  router.get('/areas', closures.areas);

  router.post('/feedback', limiter(limits.report), photoUpload, validate(schema.feedback), feedback.submit);
  router.get('/feedback/track/:ticketId', trackLimit, feedback.track);
  router.get('/feedback/track/:ticketId/qr', trackLimit, feedback.qr);
  router.get('/me/feedback', requireRole('public'), feedback.mine);

  router.get('/staff/members', requireRole(...TEAM), feedback.staff);
  router.get('/staff/feedback', requireRole(...VIEWERS), feedback.list);
  router.get('/staff/feedback/:id', requireRole(...VIEWERS), feedback.detail);
  router.get('/staff/feedback/:id/photo', requireRole(...VIEWERS), feedback.photo);
  router.patch('/staff/feedback/:id', requireRole(...TEAM), validate(schema.feedbackUpdate), feedback.update);
  router.post('/staff/feedback/:id/responses', requireRole(...TEAM), validate(schema.response), feedback.respond);

  router.get('/reports/summary', requireRole(...VIEWERS), reports.summary);
  router.get('/reports/feedback.csv', requireRole(...VIEWERS), reports.csv);
  router.get('/reports/feedback.pdf', requireRole(...VIEWERS), reports.pdf);

  router.get('/admin/users', requireRole('admin'), admin.list);
  router.post('/admin/users', requireRole('admin'), validate(schema.newUser), admin.create);
  router.patch('/admin/users/:id', requireRole('admin'), validate(schema.userUpdate), admin.update);

  router.use((req, res) => res.status(404).json({ error: 'Not found.' }));
  return router;
};
