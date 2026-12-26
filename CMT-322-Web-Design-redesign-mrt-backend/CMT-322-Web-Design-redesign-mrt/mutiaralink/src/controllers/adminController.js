const users = require('../services/userService');

module.exports = db => ({
  list: async (req, res) => res.json(await users.list(db)),
  create: async (req, res) => res.status(201).json(await users.createStaff(db, req.valid)),
  async update(req, res) {
    await users.setActive(db, Number(req.params.id), req.valid.isActive, req.user);
    res.json({ ok: true });
  }
});
