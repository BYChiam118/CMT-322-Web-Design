const users = require('../repositories/users');
const { hashPassword } = require('../utils/password');
const { HttpError } = require('../utils/errors');

async function createStaff(db, data) {
  const user = await users.create(db, { ...data, passwordHash: await hashPassword(data.password) });
  if (!user) throw new HttpError(409, 'That email is already registered.', { email: 'That email is already registered.' });
  return { id: user.id };
}

async function setActive(db, id, isActive, admin) {
  if (id === admin.id) throw new HttpError(400, 'You cannot disable your own account.');
  if (!(await users.setActive(db, id, isActive))) throw new HttpError(404, 'User not found.');
}

module.exports = { createStaff, setActive, list: users.list, staff: users.staff };
