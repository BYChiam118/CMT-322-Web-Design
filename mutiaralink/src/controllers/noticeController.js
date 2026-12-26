const notices = require('../services/noticeService');

module.exports = db => ({
  list: async (req, res) => res.json(await notices.list(db, req.valid)),
  get: async (req, res) => res.json(await notices.get(db, Number(req.params.id))),
  create: async (req, res) => res.status(201).json(await notices.create(db, req.valid, req.user.id)),
  update: async (req, res) => res.json(await notices.update(db, Number(req.params.id), req.valid)),
  remove: async (req, res) => {
    await notices.remove(db, Number(req.params.id));
    res.status(204).end();
  }
});
