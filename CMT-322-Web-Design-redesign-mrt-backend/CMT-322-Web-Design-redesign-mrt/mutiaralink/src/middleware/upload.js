const multer = require('multer');
const { HttpError } = require('../utils/errors');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 12, fieldSize: 10 * 1024 }
}).single('photo');

// Trust the file's first bytes, not its name or the type the browser claims
function imageType(buffer) {
  const hex = buffer.subarray(0, 12).toString('hex');
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (hex.startsWith('89504e470d0a1a0a')) return 'image/png';
  if (hex.startsWith('47494638')) return 'image/gif';
  if (hex.startsWith('52494646') && hex.slice(16) === '57454250') return 'image/webp';
  return null;
}

const photoUpload = (req, res, next) => upload(req, res, err => {
  if (err) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'The photo must be 2 MB or smaller.' : 'That upload could not be read.';
    return next(new HttpError(400, message, { photo: message }));
  }
  if (req.file) {
    const type = imageType(req.file.buffer);
    if (!type) return next(new HttpError(400, 'The photo must be a JPEG, PNG, GIF or WebP image.'));
    req.file.mimetype = type;
  }
  next();
});

module.exports = { photoUpload };
