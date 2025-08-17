import 'dotenv/config';
import { db } from '../src/db/pool.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

async function ensureMigrationsTable() {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now())`);
}

async function getAppliedMigrations() {
  const { rows } = await db.query(`SELECT id FROM schema_migrations ORDER BY id ASC`);
  return new Set(rows.map((r) => r.id));
}

async function applyMigration(client, id, sql) {
  console.log(`[migrate] applying ${id}...`);
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [id]);
    await client.query('COMMIT');
    console.log(`[migrate] applied ${id}`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`[migrate] failed ${id}:`, err.message);
    throw err;
  }
}

async function main() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const migrationsDir = path.resolve(__dirname, '../sql/migrations');

  await ensureMigrationsTable();
  const applied = await getAppliedMigrations();

  const files = await fs.readdir(migrationsDir);
  const sqlFiles = files.filter((f) => f.endsWith('.sql')).sort();

  const client = await db.connect();
  try {
    for (const file of sqlFiles) {
      const id = file;
      if (applied.has(id)) {
        console.log(`[migrate] skip ${id}`);
        continue;
      }
      const fullPath = path.join(migrationsDir, file);
      const sql = await fs.readFile(fullPath, 'utf8');
      await applyMigration(client, id, sql);
    }
  } finally {
    client.release();
  }

  console.log('[migrate] done');
  await db.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});


