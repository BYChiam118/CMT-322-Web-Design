// Pages that need a role are served from src/views, never from the public folder
const path = require('path');
const express = require('express');
const { VIEWERS } = require('../utils/constants');

const view = name => path.join(__dirname, '..', 'views', name);

module.exports = (...middleware) => {
  const router = express.Router();
  const guard = (page, roles) => router.get('/' + page, ...middleware, (req, res) => {
    if (!req.user) return res.redirect('/login.html?next=' + encodeURIComponent('/' + page));
    if (!roles.includes(req.user.role)) return res.redirect('/');
    res.set('Cache-Control', 'no-store').sendFile(view(page));
  });
  guard('dashboard.html', VIEWERS);
  guard('users.html', ['admin']);
  guard('my-reports.html', ['public']);
  return router;
};
