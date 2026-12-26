const { loadConfig } = require('./config');
const { createDb } = require('./db');
const { createApp } = require('./app');
const { migrate } = require('../db/migrate');
const { seed } = require('../db/seed');

async function main() {
  const config = loadConfig();
  const db = await createDb(config);
  await migrate(db);
  // On your own computer, an empty database gets sample data the first time
  if (!config.production) await seed(db);
  const server = createApp(db, config).listen(config.port, () =>
    console.log(`MutiaraLink is running at http://localhost:${config.port}`));

  const stop = () => server.close(() => db.close().finally(() => process.exit(0)));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
