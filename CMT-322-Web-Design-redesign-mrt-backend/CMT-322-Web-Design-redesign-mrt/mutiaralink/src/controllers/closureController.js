const notices = require('../services/noticeService');

module.exports = db => ({
  list: async (req, res) => res.json(await notices.closures(db)),
  areas: async (req, res) => res.json(await notices.areas(db))
});
