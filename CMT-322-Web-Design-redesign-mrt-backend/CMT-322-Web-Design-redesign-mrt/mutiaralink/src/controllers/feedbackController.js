const QRCode = require('qrcode');
const feedback = require('../services/feedbackService');
const users = require('../services/userService');

module.exports = (db, config) => ({
  async submit(req, res) {
    const ticketId = await feedback.submit(db, req.valid, req.file, req.user ? req.user.id : null);
    res.status(201).json({ ticketId });
  },
  track: async (req, res) => res.json(await feedback.track(db, req.params.ticketId)),
  async qr(req, res) {
    const ticket = await feedback.track(db, req.params.ticketId); // 404 for unknown codes
    const base = config.publicUrl || `${req.protocol}://${req.get('host')}`;
    const png = await QRCode.toBuffer(`${base}/track.html?tid=${ticket.ticketId}`, { width: 220, margin: 1 });
    res.type('png').send(png);
  },
  mine: async (req, res) => res.json(await feedback.listMine(db, req.user.id)),
  list: async (req, res) => res.json(await feedback.listAll(db)),
  detail: async (req, res) => res.json(await feedback.detail(db, Number(req.params.id), req.user)),
  update: async (req, res) => res.json(await feedback.update(db, Number(req.params.id), req.valid, req.user)),
  respond: async (req, res) => res.status(201).json(await feedback.respond(db, Number(req.params.id), req.valid.message, req.user)),
  staff: async (req, res) => res.json(await users.staff(db)),
  async photo(req, res) {
    const { mime, bytes } = await feedback.photo(db, Number(req.params.id));
    res.type(mime).send(bytes);
  }
});
