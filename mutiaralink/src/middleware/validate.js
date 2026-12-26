const { HttpError } = require('../utils/errors');

// validate(schema) checks req.body (or req.query) and stores the clean copy in req.valid
const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source] || {});
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fields[key]) fields[key] = issue.message;
    }
    return next(new HttpError(400, Object.values(fields)[0], fields));
  }
  req.valid = result.data;
  next();
};

// Turns :id in the address into a number, or answers 404
const numericId = (req, res, next, value) => {
  if (!/^\d{1,9}$/.test(value)) return next(new HttpError(404, 'Not found.'));
  next();
};

module.exports = { validate, numericId };
