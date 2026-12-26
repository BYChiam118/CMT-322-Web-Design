const notices = require('../repositories/notices');
const { noticeStatus, today } = require('../utils/dates');
const { HttpError } = require('../utils/errors');

// Turns a database row into what the pages use. Status is worked out from today's date.
function shape(row, now) {
  const { closureId, mapNo, road, detourRoute, accessInfo, weekendsOnly, ...notice } = row;
  notice.status = noticeStatus(notice.startDate, notice.endDate, now);
  notice.closure = closureId ? { id: closureId, mapNo, road, detourRoute, accessInfo, weekendsOnly } : null;
  return notice;
}

const ORDER = { Active: 0, Upcoming: 1, Completed: 2 };
const rank = n => [ORDER[n.status], n.priority === 'urgent' ? 0 : 1];

async function list(db, filters) {
  const now = today();
  return (await notices.list(db, filters))
    .map(row => shape(row, now))
    .filter(n => !filters.status || filters.status === 'All' || n.status === filters.status)
    .sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1] || a.endDate.localeCompare(b.endDate) || a.id - b.id);
}

async function get(db, id) {
  const row = await notices.find(db, id);
  if (!row) throw new HttpError(404, 'Notice not found.');
  return shape(row, today());
}

// Closures that are running or still to come, in the order they are drawn
async function closures(db) {
  return (await list(db, {}))
    .filter(n => n.closure && n.status !== 'Completed')
    .map(n => ({ ...n.closure, noticeId: n.id, area: n.area, areaId: n.areaId, hours: n.hours,
      startDate: n.startDate, endDate: n.endDate, status: n.status, priority: n.priority }))
    .sort((a, b) => (a.mapNo || 99) - (b.mapNo || 99) || a.startDate.localeCompare(b.startDate));
}

async function checkArea(db, areaId) {
  if (!(await notices.areas(db)).some(a => a.id === areaId)) {
    throw new HttpError(400, 'Choose a part of the route.', { areaId: 'Choose a part of the route.' });
  }
}

async function create(db, data, userId) {
  await checkArea(db, data.areaId);
  const id = await db.tx(async t => {
    const newId = await notices.insert(t, data, userId);
    await notices.saveClosure(t, newId, data);
    return newId;
  });
  return get(db, id);
}

async function update(db, id, data) {
  await checkArea(db, data.areaId);
  await db.tx(async t => {
    if (!(await notices.update(t, id, data))) throw new HttpError(404, 'Notice not found.');
    await notices.saveClosure(t, id, data);
  });
  return get(db, id);
}

async function remove(db, id) {
  if (!(await notices.remove(db, id))) throw new HttpError(404, 'Notice not found.');
}

module.exports = { list, get, closures, create, update, remove, areas: notices.areas };
