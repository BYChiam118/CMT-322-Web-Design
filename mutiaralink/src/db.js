// One small interface over two PostgreSQL drivers:
//   DATABASE_URL set  -> a real PostgreSQL server (Neon in production)
//   DATABASE_URL empty -> PGlite, PostgreSQL that runs inside Node (no install needed)
async function createDb({ databaseUrl, dataDir }) {
  if (databaseUrl) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: databaseUrl });
    pool.on('error', err => console.error('Database connection error:', err.message));
    return {
      query: (text, params) => pool.query(text, params),
      exec: sql => pool.query(sql),
      async tx(work) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await work({ query: (t, p) => client.query(t, p) });
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      },
      close: () => pool.end()
    };
  }

  const { PGlite } = require('@electric-sql/pglite');
  const lite = dataDir ? new PGlite(dataDir) : new PGlite(); // no folder = in memory (tests)
  await lite.waitReady;
  return {
    query: (text, params) => lite.query(text, params),
    exec: sql => lite.exec(sql),
    tx: work => lite.transaction(t => work({ query: (text, params) => t.query(text, params) })),
    close: () => lite.close()
  };
}

module.exports = { createDb };
