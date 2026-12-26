// All settings come from environment variables (see .env.example).
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

function loadConfig(overrides = {}) {
  const env = process.env;
  const production = env.NODE_ENV === 'production';
  const config = {
    production,
    port: Number(env.PORT) || 3000,
    databaseUrl: env.DATABASE_URL || '',
    // Used only when DATABASE_URL is empty: an embedded PostgreSQL saved in this folder
    dataDir: path.join(__dirname, '..', '..', '.data'),
    sessionSecret: env.SESSION_SECRET || '',
    publicUrl: env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || '',
    idleTimeoutMs: 20 * 60 * 1000,
    absoluteTimeoutMs: 8 * 60 * 60 * 1000,
    limits: { login: 10, register: 10, track: 60, report: 20 }, // requests per 15 minutes per IP
    ...overrides
  };
  if (config.production && (!config.databaseUrl || config.sessionSecret.length < 32)) {
    throw new Error('Production needs DATABASE_URL and a SESSION_SECRET of at least 32 characters.');
  }
  // In development a random secret is fine: you just sign in again after a restart
  if (!config.sessionSecret) config.sessionSecret = crypto.randomBytes(32).toString('hex');
  return config;
}

module.exports = { loadConfig };
