const fs = require('fs');
const path = require('path');

async function migrate(db) {
  const dir = path.join(__dirname, 'migrations');
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  }
}

module.exports = { migrate };
