import 'dotenv/config';
import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set');
}

export const db = new Pool({
  connectionString: databaseUrl,
  max: 10
});

db.on('error', (err) => {
  console.error('[db] Unexpected error on idle client', err);
});


