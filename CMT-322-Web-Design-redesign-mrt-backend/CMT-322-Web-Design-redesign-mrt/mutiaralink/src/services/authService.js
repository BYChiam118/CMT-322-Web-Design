const users = require('../repositories/users');
const { hashPassword, verifyPassword } = require('../utils/password');
const { HttpError } = require('../utils/errors');

// Checked when the email is unknown, so both cases take about the same time
let dummyHash;

const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });

async function register(db, data) {
  const user = await users.create(db, {
    ...data, role: 'public', passwordHash: await hashPassword(data.password)
  });
  if (!user) throw new HttpError(409, 'That email is already registered.', { email: 'That email is already registered.' });
  return user;
}

async function login(db, { email, password }) {
  const user = await users.findByEmail(db, email);
  if (!dummyHash) dummyHash = await hashPassword('not-a-real-password');
  const ok = await verifyPassword(user ? user.password_hash : dummyHash, password);
  // One message for every failure, so nobody can find out which emails exist
  if (!user || !ok || !user.is_active) throw new HttpError(401, 'Wrong email or password.');
  return user;
}

module.exports = { register, login, publicUser };
