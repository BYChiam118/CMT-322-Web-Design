// SQL only. Values are always passed as $1, $2 ... so input can never become SQL.
const one = async (db, sql, params) => (await db.query(sql, params)).rows[0] || null;

module.exports = {
  findById: (db, id) => one(db, 'SELECT * FROM users WHERE id = $1', [id]),
  findByEmail: (db, email) => one(db, 'SELECT * FROM users WHERE email = $1', [email]),
  create: (db, u) => one(db,
    `INSERT INTO users (name, email, password_hash, role, public_type, staff_id)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (email) DO NOTHING RETURNING *`,
    [u.name, u.email, u.passwordHash, u.role, u.publicType || null, u.staffId || null]),
  list: async db => (await db.query(
    `SELECT id, name, email, role, public_type AS "publicType", staff_id AS "staffId", is_active AS "isActive"
     FROM users ORDER BY role, name`)).rows,
  staff: async db => (await db.query(
    `SELECT id, name FROM users WHERE role IN ('project_team','admin') AND is_active ORDER BY name`)).rows,
  setActive: (db, id, isActive) => one(db, 'UPDATE users SET is_active = $2 WHERE id = $1 RETURNING id', [id, isActive])
};
