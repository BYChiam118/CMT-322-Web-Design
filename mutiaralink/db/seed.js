// npm run seed            adds sample data if the database is empty
// npm run seed -- --reset deletes everything first
const crypto = require('crypto');
const { migrate } = require('./migrate');
const { NOTICES, CLOSURES, TICKETS } = require('./seed-data');
const { hashPassword } = require('../src/utils/password');
const { newTicketId } = require('../src/utils/ids');
const { today, addDays } = require('../src/utils/dates');

const AREAS = [
  ['North section', 'Jalan Magazine, Gat Lebuh Cecil'],
  ['Middle section', 'Jalan Sultan Azlan Shah, Jalan Tengah'],
  ['South section', 'Jalan Kampung Relau, Jalan Tun Dr Awang']
];
const ACCOUNTS = [
  ['System Admin', 'admin@mutiaralink.test', 'admin', null],
  ['Project Team', 'team@mutiaralink.test', 'project_team', null],
  ['Agency Officer', 'agency@mutiaralink.test', 'agency', null],
  ['Sample Resident', 'resident@mutiaralink.test', 'public', 'resident']
];
const MONTH = { Oct: '10', Nov: '11' };

async function seed(db, { reset = false, quiet = false, password = process.env.SEED_PASSWORD } = {}) {
  if (reset) {
    await db.exec('TRUNCATE session, feedback_photos, feedback_events, responses, feedback, road_closures, notices, areas, users RESTART IDENTITY CASCADE');
  }
  if ((await db.query('SELECT 1 FROM users LIMIT 1')).rows.length) return false;
  if (password && password.length < 10) throw new Error('SEED_PASSWORD needs at least 10 characters.');
  if (!password && process.env.NODE_ENV === 'production') throw new Error('Set SEED_PASSWORD before seeding production.');

  // Shift by whole weeks so weekend closures still fall on weekends
  const days = Math.round((Date.parse(today()) - Date.parse('2026-11-14')) / 86400000 / 7) * 7;
  const shift = iso => addDays(iso, days);
  const stamp = dayMonth => {
    const [day, month] = dayMonth.split(' ');
    return shift(`2026-${MONTH[month]}-${day.padStart(2, '0')}`) + 'T10:00:00+08:00';
  };

  const printed = [];
  const userIds = {};
  for (const [name, email, role, publicType] of ACCOUNTS) {
    const secret = password || crypto.randomBytes(9).toString('base64url');
    const { rows } = await db.query(
      'INSERT INTO users (name, email, password_hash, role, public_type) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [name, email, await hashPassword(secret), role, publicType]);
    userIds[role] = rows[0].id;
    printed.push(`  ${role.padEnd(13)} ${email.padEnd(28)} ${password ? '(your SEED_PASSWORD)' : secret}`);
  }

  const areaIds = {};
  for (const [name, roads] of AREAS) {
    const { rows } = await db.query('INSERT INTO areas (name, roads) VALUES ($1,$2) RETURNING id', [name, roads]);
    areaIds[name] = rows[0].id;
  }

  for (const n of NOTICES) {
    const { rows } = await db.query(
      `INSERT INTO notices (title, type, priority, area_id, roads, start_date, end_date, hours, summary, details, action, published_by, last_updated)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
      [n.title, n.type, n.priority, areaIds[n.area], n.roads, shift(n.startDate), shift(n.endDate), n.hours,
        n.summary, n.details, n.action, userIds.project_team, shift(n.updated) + 'T09:00:00+08:00']);
    const c = CLOSURES.find(item => item.noticeId === n.id);
    if (c) {
      await db.query(
        `INSERT INTO road_closures (notice_id, area_id, map_no, road, start_date, end_date, detour_route, access_info, weekends_only)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [rows[0].id, areaIds[n.area], c.id, c.road, shift(n.startDate), shift(n.endDate), c.detour, c.access,
          n.hours.startsWith('Saturdays')]);
    }
  }

  const codes = [];
  for (const t of [...TICKETS].reverse()) {
    const ticketId = newTicketId();
    codes.push(`${ticketId} (${t.status})`);
    const { rows } = await db.query(
      `INSERT INTO feedback (ticket_id, submitted_by, area_id, category, location, description, status, date_submitted)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [ticketId, t.status === 'Submitted' ? userIds.public : null, areaIds[t.area], t.category, t.where,
        `Sample report about ${t.category.toLowerCase()} at ${t.where}.`, t.status, stamp(t.dates[0])]);
    const steps = ['Submitted', 'Under review', 'In progress', 'Resolved'];
    for (let i = 0; i < t.dates.length; i++) {
      await db.query('INSERT INTO feedback_events (feedback_id, status, changed_at) VALUES ($1,$2,$3)',
        [rows[0].id, steps[i], stamp(t.dates[i])]);
    }
    for (const reply of t.replies) {
      await db.query('INSERT INTO responses (feedback_id, staff_id, message, date_responded) VALUES ($1,$2,$3,$4)',
        [rows[0].id, userIds.project_team, reply.text, stamp(reply.date)]);
    }
  }

  if (!quiet) {
    console.log('\nSample data added. Accounts (note these down, they are shown once):');
    console.log(printed.join('\n'));
    console.log('Sample tickets: ' + codes.join(', ') + '\n');
  }
  return true;
}

module.exports = { seed };

if (require.main === module) {
  (async () => {
    const { loadConfig } = require('../src/config');
    const { createDb } = require('../src/db');
    const db = await createDb(loadConfig());
    await migrate(db);
    const added = await seed(db, { reset: process.argv.includes('--reset') });
    if (!added) console.log('The database already has data. Use: npm run seed -- --reset');
    await db.close();
  })().catch(err => { console.error(err.message); process.exit(1); });
}
