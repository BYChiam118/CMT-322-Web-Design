const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

// Security headers, including the Content Security Policy that blocks injected scripts
function securityHeaders(config) {
  return helmet({
    contentSecurityPolicy: {
      directives: { 'upgrade-insecure-requests': config.production ? [] : null }
    },
    strictTransportSecurity: config.production ? { maxAge: 31536000 } : false
  });
}

// In production, send every http:// request to https://
function forceHttps(config) {
  return (req, res, next) => {
    if (!config.production || req.secure) return next();
    res.redirect(301, 'https://' + req.get('host') + req.originalUrl);
  };
}

const limiter = (limit, extra = {}) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Wait 15 minutes and try again.' },
  ...extra
});

module.exports = { securityHeaders, forceHttps, limiter };
