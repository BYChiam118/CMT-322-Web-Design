const LOCAL = column => `to_char(${column} AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM-DD')`;

const SELECT = `
  SELECT f.id, f.ticket_id AS "ticketId", f.category, a.name AS area, f.location, f.status,
         ${LOCAL('f.date_submitted')} AS "dateSubmitted",
         to_char(f.occurred_at AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM-DD HH24:MI') AS "occurredAt",
         f.description, f.contact_name AS "contactName", f.contact_email AS "contactEmail",
         f.assigned_to AS "assignedTo", u.name AS "assigneeName",
         EXISTS (SELECT 1 FROM feedback_photos p WHERE p.feedback_id = f.id) AS "hasPhoto"
  FROM feedback f
  LEFT JOIN areas a ON a.id = f.area_id
  LEFT JOIN users u ON u.id = f.assigned_to`;

const one = async (db, sql, params) => (await db.query(sql, params)).rows[0] || null;
const many = async (db, sql, params) => (await db.query(sql, params)).rows;

module.exports = {
  insert: (db, f) => one(db,
    `INSERT INTO feedback (ticket_id, submitted_by, area_id, category, location, occurred_at, description, contact_name, contact_email)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (ticket_id) DO NOTHING RETURNING id, ticket_id AS "ticketId"`,
    [f.ticketId, f.userId, f.areaId || null, f.category, f.location,
      f.occurredAt ? f.occurredAt + ':00+08:00' : null, f.description, f.name, f.email]),
  addPhoto: (db, feedbackId, mime, bytes) => db.query(
    'INSERT INTO feedback_photos (feedback_id, mime_type, bytes) VALUES ($1,$2,$3)', [feedbackId, mime, bytes]),
  photo: (db, feedbackId) => one(db, 'SELECT mime_type AS mime, bytes FROM feedback_photos WHERE feedback_id = $1', [feedbackId]),
  addEvent: (db, feedbackId, status, userId) => db.query(
    'INSERT INTO feedback_events (feedback_id, status, changed_by) VALUES ($1,$2,$3)', [feedbackId, status, userId]),

  findByTicketId: (db, ticketId) => one(db, SELECT + ' WHERE f.ticket_id = $1', [ticketId]),
  findById: (db, id) => one(db, SELECT + ' WHERE f.id = $1', [id]),
  list: db => many(db, SELECT + ' ORDER BY f.date_submitted DESC, f.id DESC'),
  listByUser: (db, userId) => many(db, SELECT + ' WHERE f.submitted_by = $1 ORDER BY f.date_submitted DESC, f.id DESC', [userId]),

  events: (db, id) => many(db,
    `SELECT status, ${LOCAL('changed_at')} AS date FROM feedback_events WHERE feedback_id = $1 ORDER BY changed_at, id`, [id]),
  responses: (db, id) => many(db,
    `SELECT message, ${LOCAL('date_responded')} AS date FROM responses WHERE feedback_id = $1 ORDER BY date_responded DESC, id DESC`, [id]),
  addResponse: (db, feedbackId, staffId, message) => db.query(
    'INSERT INTO responses (feedback_id, staff_id, message) VALUES ($1,$2,$3)', [feedbackId, staffId, message]),

  setStatus: (db, id, status) => db.query('UPDATE feedback SET status = $2 WHERE id = $1', [id, status]),
  assign: (db, id, userId) => db.query('UPDATE feedback SET assigned_to = $2 WHERE id = $1', [id, userId]),

  // column is chosen from this fixed list, never from user input
  async countBy(db, key) {
    const column = { status: 'f.status', category: 'f.category', area: "COALESCE(a.name, 'Not sure')" }[key];
    return many(db, `SELECT ${column} AS label, COUNT(*)::int AS count FROM feedback f
      LEFT JOIN areas a ON a.id = f.area_id GROUP BY 1 ORDER BY 2 DESC, 1`);
  }
};
