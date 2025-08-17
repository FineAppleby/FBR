import 'dotenv/config';
import { Client } from 'pg';

const adminUrl = process.env.POSTGRES_ADMIN_URL;
const dbName = process.env.FBR_DB_NAME || 'fbr';
const dbUser = process.env.FBR_DB_USER || 'fbr';
const dbPass = process.env.FBR_DB_PASSWORD || 'fbr';

if (!adminUrl) {
  console.error('POSTGRES_ADMIN_URL is not set. Example: postgresql://postgres:password@localhost:5432/postgres');
  process.exit(1);
}

async function ensureRole(client, role, pass) {
  const exists = await client.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [role]);
  if (exists.rowCount) {
    console.log(`[db:create] role ${role} exists`);
    return;
  }
  await client.query(`CREATE ROLE ${role} LOGIN PASSWORD $1`, [pass]);
  console.log(`[db:create] role ${role} created`);
}

async function ensureDatabase(client, name, owner) {
  const exists = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [name]);
  if (exists.rowCount) {
    console.log(`[db:create] database ${name} exists`);
    return;
  }
  await client.query(`CREATE DATABASE ${name} OWNER ${owner}`);
  console.log(`[db:create] database ${name} created`);
}

async function grantPrivileges(client, name, role) {
  await client.query(`GRANT ALL PRIVILEGES ON DATABASE ${name} TO ${role}`);
  console.log(`[db:create] granted privileges on ${name} to ${role}`);
}

async function main() {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await ensureRole(client, dbUser, dbPass);
    await ensureDatabase(client, dbName, dbUser);
    await grantPrivileges(client, dbName, dbUser);
    console.log('[db:create] done');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});


