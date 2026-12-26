const repo = require('../repositories/feedback');
const notices = require('../repositories/notices');
const users = require('../repositories/users');
const { newTicketId } = require('../utils/ids');
const { HttpError } = require('../utils/errors');

async function submit(db, data, file, userId) {
  if (data.areaId && !(await notices.areas(db)).some(a => a.id === data.areaId)) {
    throw new HttpError(400, 'Choose a part of the route.', { areaId: 'Choose a part of the route.' });
  }
  return db.tx(async t => {
    let row = null;
    // Try again in the very unlikely case the random code is already taken
    for (let attempt = 0; !row && attempt < 5; attempt++) {
      row = await repo.insert(t, { ...data, userId, ticketId: newTicketId() });
    }
    if (!row) throw new Error('Could not create a ticket number');
    await repo.addEvent(t, row.id, 'Submitted', userId);
    if (file) await repo.addPhoto(t, row.id, file.mimetype, file.buffer);
    return row.ticketId;
  });
}

// What anyone holding the ticket ID may see: no description or contact details
async function track(db, ticketId) {
  const f = await repo.findByTicketId(db, String(ticketId).toUpperCase());
  if (!f) throw new HttpError(404, 'No ticket with that number.');
  return {
    ticketId: f.ticketId, category: f.category, area: f.area, location: f.location,
    status: f.status, dateSubmitted: f.dateSubmitted,
    events: await repo.events(db, f.id), responses: await repo.responses(db, f.id)
  };
}

const summaryRow = f => ({
  id: f.id, ticketId: f.ticketId, category: f.category, area: f.area, status: f.status,
  dateSubmitted: f.dateSubmitted, assigneeName: f.assigneeName
});

const listAll = async db => (await repo.list(db)).map(summaryRow);
const listMine = async (db, userId) => (await repo.listByUser(db, userId)).map(summaryRow);

async function detail(db, id, viewer) {
  const f = await repo.findById(db, id);
  if (!f) throw new HttpError(404, 'Ticket not found.');
  if (viewer.role === 'agency') { delete f.contactName; delete f.contactEmail; }
  return { ...f, events: await repo.events(db, id), responses: await repo.responses(db, id) };
}

async function update(db, id, change, viewer) {
  const f = await repo.findById(db, id);
  if (!f) throw new HttpError(404, 'Ticket not found.');
  if (change.assignedTo && !(await users.staff(db)).some(u => u.id === change.assignedTo)) {
    throw new HttpError(400, 'Choose an active project team member.');
  }
  await db.tx(async t => {
    if (change.assignedTo !== undefined) await repo.assign(t, id, change.assignedTo);
    if (change.status && change.status !== f.status) {
      await repo.setStatus(t, id, change.status);
      await repo.addEvent(t, id, change.status, viewer.id);
    }
  });
  return detail(db, id, viewer);
}

async function respond(db, id, message, viewer) {
  if (!(await repo.findById(db, id))) throw new HttpError(404, 'Ticket not found.');
  await repo.addResponse(db, id, viewer.id, message);
  return detail(db, id, viewer);
}

async function photo(db, id) {
  const row = await repo.photo(db, id);
  if (!row) throw new HttpError(404, 'No photo.');
  return { mime: row.mime, bytes: Buffer.from(row.bytes) };
}

module.exports = { submit, track, listAll, listMine, detail, update, respond, photo };
