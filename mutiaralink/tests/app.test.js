// npm test : runs the whole app against an in-memory PostgreSQL
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const request = require('supertest');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');
const { migrate } = require('../db/migrate');
const { seed } = require('../db/seed');
const { today, addDays } = require('../src/utils/dates');

const PASSWORD = crypto.randomBytes(12).toString('base64url'); // new for every run
let db, app, config;

test.before(async () => {
  db = await createDb({});
  await migrate(db);
  await seed(db, { quiet: true, password: PASSWORD });
  config = loadConfig({
    databaseUrl: '', production: false, pruneSessions: false, publicUrl: '',
    limits: { login: 100, register: 100, track: 500, report: 100 }
  });
  app = createApp(db, config);
});
test.after(() => db.close());

// A browser-like visitor that keeps cookies and sends the CSRF token
async function visitor(email, target = app) {
  const agent = request.agent(target);
  // for file uploads: a POST with the token already set (wrapped so it is not sent too early)
  const upload = async url => {
    const { body } = await agent.get('/api/csrf-token');
    return { req: agent.post(url).set('x-csrf-token', body.token) };
  };
  const call = (method, url, body) => agent.get('/api/csrf-token')
    .then(r => agent[method](url).set('x-csrf-token', r.body.token).send(body));
  if (email) {
    const res = await call('post', '/api/auth/login', { email: email + '@mutiaralink.test', password: PASSWORD });
    assert.equal(res.status, 200);
  }
  return { agent, call, upload };
}

const notice = extra => ({
  title: 'Lane closure', type: 'Road closure', priority: 'urgent', areaId: 2, roads: 'Jalan Tengah',
  startDate: today(), endDate: addDays(today(), 5), hours: 'All day', summary: 'Summary', details: 'Details', action: 'Action',
  closure: { road: 'Jalan Tengah', detourRoute: 'Jalan Relau', accessInfo: '', weekendsOnly: false }, ...extra
});

test('the public can read, filter and search notices', async () => {
  const all = await request(app).get('/api/notices');
  assert.equal(all.status, 200);
  assert.equal(all.body.length, 7);
  assert.equal(all.body[0].status, 'Active');
  const south = await request(app).get('/api/notices?area=South%20section&status=All&q=');
  assert.ok(south.body.length > 0 && south.body.every(n => n.area === 'South section'));
  assert.equal((await request(app).get('/api/notices?q=%25')).body.length, 0); // % is plain text
  assert.equal((await request(app).get('/api/notices/999')).status, 404);
  assert.equal((await request(app).get('/api/notices/abc')).status, 404);
  assert.equal((await request(app).get('/api/closures')).status, 200);
});

test('passwords are stored as argon2id hashes', async () => {
  const { rows } = await db.query('SELECT password_hash FROM users');
  assert.ok(rows.every(r => r.password_hash.startsWith('$argon2id$')));
});

test('a POST without the CSRF token is refused', async () => {
  const res = await request(app).post('/api/feedback').send({ category: 'Safety', description: 'x' });
  assert.equal(res.status, 403);
  assert.equal(res.body.code, 'CSRF');
});

test('SQL injection at sign-in does not work', async () => {
  const v = await visitor();
  const res = await v.call('post', '/api/auth/login', { email: "' OR 1=1 --", password: "' OR 1=1 --" });
  assert.equal(res.status, 401);
});

test('signing in gives a new HttpOnly session, and signing out ends it', async () => {
  const v = await visitor();
  const first = await v.agent.get('/api/csrf-token');
  const before = first.headers['set-cookie'][0];
  const login = await v.call('post', '/api/auth/login', { email: 'team@mutiaralink.test', password: PASSWORD });
  const after = login.headers['set-cookie'][0];
  assert.match(after, /HttpOnly/);
  assert.match(after, /SameSite=Lax/);
  assert.notEqual(before.split(';')[0], after.split(';')[0]);
  assert.equal((await v.agent.get('/api/staff/feedback')).status, 200);
  await v.call('post', '/api/auth/logout');
  assert.equal((await v.agent.get('/api/staff/feedback')).status, 401);
});

test('a session ends after the absolute time limit', async () => {
  const short = createApp(db, { ...config, absoluteTimeoutMs: 50 });
  const v = await visitor('team', short);
  await new Promise(r => setTimeout(r, 80));
  assert.equal((await v.agent.get('/api/staff/feedback')).status, 401);
});

test('pages and APIs are limited by role', async () => {
  const page = await request(app).get('/dashboard.html');
  assert.equal(page.status, 302);
  assert.match(page.headers.location, /^\/login\.html/);
  assert.equal((await request(app).get('/api/staff/feedback')).status, 401);

  const resident = await visitor('resident');
  assert.equal((await resident.agent.get('/api/staff/feedback')).status, 403);
  assert.equal((await resident.agent.get('/dashboard.html')).status, 302);
  assert.equal((await resident.agent.get('/my-reports.html')).status, 200);

  const agency = await visitor('agency');
  assert.equal((await agency.agent.get('/dashboard.html')).status, 200);
  const list = await agency.agent.get('/api/staff/feedback');
  const detail = await agency.agent.get('/api/staff/feedback/' + list.body[0].id);
  assert.ok(!('contactEmail' in detail.body));
  assert.equal((await agency.call('post', '/api/notices', notice())).status, 403);
  assert.equal((await agency.call('patch', '/api/staff/feedback/' + list.body[0].id, { status: 'Resolved' })).status, 403);

  const team = await visitor('team');
  assert.equal((await team.agent.get('/api/admin/users')).status, 403);
});

test('a report can be sent, tracked and answered', async () => {
  const resident = await visitor('resident');
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const sent = await (await resident.upload('/api/feedback')).req
    .field('category', 'Safety').field('areaId', '2').field('location', 'Bus stop')
    .field('occurredAt', '2026-12-01T09:30').field('description', '<script>alert(1)</script>')
    .field('name', 'Aina').field('email', 'aina@example.com')
    .attach('photo', png, 'a.png');
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  const code = sent.body.ticketId;
  assert.match(code, /^MUT-[2-9A-HJKMNP-Z]{6}$/);

  const tracked = await request(app).get('/api/feedback/track/' + code.toLowerCase());
  assert.equal(tracked.body.status, 'Submitted');
  assert.ok(!('description' in tracked.body) && !('contactEmail' in tracked.body));
  assert.equal((await request(app).get(`/api/feedback/track/${code}/qr`)).headers['content-type'], 'image/png');
  assert.ok((await resident.agent.get('/api/me/feedback')).body.some(f => f.ticketId === code));

  const team = await visitor('team');
  const id = (await team.agent.get('/api/staff/feedback')).body.find(f => f.ticketId === code).id;
  const full = await team.agent.get('/api/staff/feedback/' + id);
  assert.equal(full.body.contactEmail, 'aina@example.com');
  assert.equal(full.body.occurredAt, '2026-12-01 09:30');
  const photo = await team.agent.get(`/api/staff/feedback/${id}/photo`);
  assert.equal(photo.headers['content-type'], 'image/png');
  assert.deepEqual(photo.body, png);

  const me = (await team.agent.get('/api/staff/members')).body[0].id;
  const updated = await team.call('patch', '/api/staff/feedback/' + id, { status: 'In progress', assignedTo: me });
  assert.equal(updated.body.status, 'In progress');
  await team.call('post', `/api/staff/feedback/${id}/responses`, { message: 'On it' });
  const after = await request(app).get('/api/feedback/track/' + code);
  assert.equal(after.body.responses[0].message, 'On it');
  assert.deepEqual(after.body.events.map(e => e.status), ['Submitted', 'In progress']);
});

test('bad input and non-image uploads are rejected', async () => {
  const v = await visitor();
  const bad = await v.call('post', '/api/feedback', { category: 'Nope', description: '' });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.fields.category && bad.body.fields.description);
  const file = await (await v.upload('/api/feedback')).req.field('category', 'Safety').field('description', 'x')
    .attach('photo', Buffer.from('<html></html>'), 'fake.png');
  assert.equal(file.status, 400);
  const big = await (await v.upload('/api/feedback')).req.field('category', 'Safety').field('description', 'x')
    .attach('photo', Buffer.alloc(2 * 1024 * 1024 + 1), 'big.png');
  assert.equal(big.status, 400);
});

test('the project team publishes and edits notices; only admin deletes', async () => {
  const team = await visitor('team');
  assert.equal((await team.call('post', '/api/notices', notice({ endDate: addDays(today(), -1) }))).status, 400);
  const made = await team.call('post', '/api/notices', notice());
  assert.equal(made.status, 201);
  assert.equal(made.body.closure.detourRoute, 'Jalan Relau');
  const edited = await team.call('patch', '/api/notices/' + made.body.id, notice({ title: 'Changed', closure: null }));
  assert.equal(edited.body.title, 'Changed');
  assert.equal(edited.body.closure, null);
  assert.equal((await team.call('delete', '/api/notices/' + made.body.id)).status, 403);
  const admin = await visitor('admin');
  assert.equal((await admin.call('delete', '/api/notices/' + made.body.id)).status, 204);
});

test('reports export as CSV and PDF, without formulas or contact details', async () => {
  const v = await visitor();
  await v.call('post', '/api/feedback', { category: 'Safety', description: 'x', location: '=1+1', email: 'p@example.com' });
  const agency = await visitor('agency');
  const csv = await agency.agent.get('/api/reports/feedback.csv');
  assert.match(csv.text, /"'=1\+1"/);
  assert.ok(!csv.text.includes('p@example.com'));
  const pdf = await agency.agent.get('/api/reports/feedback.pdf').buffer(true).parse((res, done) => {
    const parts = [];
    res.on('data', d => parts.push(d));
    res.on('end', () => done(null, Buffer.concat(parts)));
  });
  assert.equal(pdf.body.subarray(0, 4).toString(), '%PDF');
  assert.ok((await agency.agent.get('/api/reports/summary')).body.total >= 6);
});

test('admin adds staff, and a disabled account loses access at once', async () => {
  const admin = await visitor('admin');
  const added = await admin.call('post', '/api/admin/users',
    { name: 'New Person', email: 'new@mutiaralink.test', password: PASSWORD, role: 'project_team', staffId: 'S1' });
  assert.equal(added.status, 201);
  const person = await visitor('new');
  await admin.call('patch', '/api/admin/users/' + added.body.id, { isActive: false });
  assert.equal((await person.agent.get('/api/staff/feedback')).status, 401);
  const self = (await admin.agent.get('/api/auth/me')).body.user.id;
  assert.equal((await admin.call('patch', '/api/admin/users/' + self, { isActive: false })).status, 400);
});

test('nobody can register as staff', async () => {
  const v = await visitor();
  const res = await v.call('post', '/api/auth/register',
    { name: 'Eve', email: 'eve@example.com', password: PASSWORD, publicType: 'resident', role: 'admin' });
  assert.equal(res.status, 400);
});

test('repeated wrong passwords are rate limited', async () => {
  const strict = createApp(db, { ...config, limits: { ...config.limits, login: 3 } });
  const v = await visitor(null, strict);
  const codes = [];
  for (let i = 0; i < 4; i++) {
    codes.push((await v.call('post', '/api/auth/login', { email: 'team@mutiaralink.test', password: 'wrong' })).status);
  }
  assert.deepEqual(codes, [401, 401, 401, 429]);
});

test('production redirects to HTTPS and sets a Secure cookie', async () => {
  const live = createApp(db, { ...config, production: true });
  const plain = await request(live).get('/').set('Host', 'example.test');
  assert.equal(plain.status, 301);
  assert.equal(plain.headers.location, 'https://example.test/');
  const secure = await request(live).get('/api/csrf-token').set('X-Forwarded-Proto', 'https');
  assert.match(secure.headers['set-cookie'][0], /Secure/);
  assert.ok(secure.headers['strict-transport-security']);
});
