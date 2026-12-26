// The last stop: turns any error into a short JSON answer without leaking internals
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({ error: 'Your page is out of date. Reload and try again.', code: 'CSRF' });
  }
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong on the server.' : err.message,
    fields: err.fields
  });
}

module.exports = { errorHandler };
