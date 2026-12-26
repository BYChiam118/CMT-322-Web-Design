const reports = require('../services/reportService');

module.exports = db => ({
  summary: async (req, res) => res.json(await reports.summary(db)),
  csv: async (req, res) => res.attachment('mutiaralink-feedback.csv').send(await reports.csv(db)),
  pdf: async (req, res) => {
    res.attachment('mutiaralink-feedback.pdf');
    await reports.pdf(db, res);
  }
});
