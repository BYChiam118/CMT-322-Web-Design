const SELECT = `
  SELECT n.id, n.title, n.type, n.priority, n.area_id AS "areaId", a.name AS area, n.roads,
         n.start_date::text AS "startDate", n.end_date::text AS "endDate", n.hours,
         n.summary, n.details, n.action,
         to_char(n.last_updated AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM-DD') AS updated,
         c.id AS "closureId", c.map_no AS "mapNo", c.road, c.detour_route AS "detourRoute",
         c.access_info AS "accessInfo", c.weekends_only AS "weekendsOnly"
  FROM notices n
  JOIN areas a ON a.id = n.area_id
  LEFT JOIN road_closures c ON c.notice_id = n.id`;

const values = n => [n.title, n.type, n.priority, n.areaId, n.roads, n.startDate, n.endDate,
  n.hours, n.summary, n.details, n.action];

module.exports = {
  // search looks in title, roads, summary, details and detour; % and _ typed by the user are treated as plain text
  async list(db, { area, type, q }) {
    const where = [];
    const params = [];
    const add = (sql, value) => { params.push(value); where.push(sql.replaceAll('?', '$' + params.length)); };
    if (area && area !== 'All') add('a.name = ?', area);
    if (type && type !== 'All') add('n.type = ?', type);
    if (q && q.trim()) {
      add(`(n.title ILIKE ? OR n.roads ILIKE ? OR n.summary ILIKE ? OR n.details ILIKE ? OR coalesce(c.detour_route, '') ILIKE ?)`, '%' + q.trim().replace(/[\\%_]/g, '\\$&') + '%');
    }
    return (await db.query(SELECT + (where.length ? ' WHERE ' + where.join(' AND ') : ''), params)).rows;
  },

  async find(db, id) {
    return (await db.query(SELECT + ' WHERE n.id = $1', [id])).rows[0] || null;
  },

  async insert(db, n, userId) {
    const { rows } = await db.query(
      `INSERT INTO notices (title, type, priority, area_id, roads, start_date, end_date, hours, summary, details, action, published_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`, [...values(n), userId]);
    return rows[0].id;
  },

  async update(db, id, n) {
    const { rows } = await db.query(
      `UPDATE notices SET title=$1, type=$2, priority=$3, area_id=$4, roads=$5, start_date=$6, end_date=$7,
         hours=$8, summary=$9, details=$10, action=$11, last_updated=now() WHERE id=$12 RETURNING id`,
      [...values(n), id]);
    return rows.length > 0;
  },

  // A notice has at most one road closure; it takes the notice's area and dates
  async saveClosure(db, noticeId, n) {
    if (!n.closure) return db.query('DELETE FROM road_closures WHERE notice_id = $1', [noticeId]);
    const c = n.closure;
    return db.query(
      `INSERT INTO road_closures (notice_id, area_id, road, start_date, end_date, detour_route, access_info, weekends_only)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (notice_id) DO UPDATE SET area_id=$2, road=$3, start_date=$4, end_date=$5,
         detour_route=$6, access_info=$7, weekends_only=$8`,
      [noticeId, n.areaId, c.road, n.startDate, n.endDate, c.detourRoute, c.accessInfo, c.weekendsOnly]);
  },

  async remove(db, id) {
    return (await db.query('DELETE FROM notices WHERE id = $1 RETURNING id', [id])).rows.length > 0;
  },

  async areas(db) {
    return (await db.query('SELECT id, name, roads FROM areas ORDER BY id')).rows;
  }
};
