import 'dotenv/config';
import { db } from '../src/db/pool.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

async function runSeed(sql, name) {
  console.log(`[seed] applying ${name}...`);
  try {
    await db.query(sql);
    console.log(`[seed] applied ${name}`);
  } catch (err) {
    console.error(`[seed] failed ${name}:`, err.message);
    throw err;
  }
}

async function main() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const seedsDir = path.resolve(__dirname, '../sql/seeds');

  const files = await fs.readdir(seedsDir);
  const sqlFiles = files.filter((f) => f.endsWith('.sql')).sort();
  for (const file of sqlFiles) {
    const fullPath = path.join(seedsDir, file);
    const sql = await fs.readFile(fullPath, 'utf8');
    await runSeed(sql, file);
  }

  await db.end();
  console.log('[seed] done');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});


