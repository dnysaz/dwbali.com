// Buat tabel auth_transfers untuk transfer sesi login OAuth ke PWA iOS standalone.
// Jalankan: npm run setup:auth
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
config();

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diset.');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

await sql`
  CREATE TABLE IF NOT EXISTS auth_transfers (
    id varchar(64) PRIMARY KEY,
    token text NOT NULL,
    next varchar(500) DEFAULT '' NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL
  )
`;

await sql`CREATE INDEX IF NOT EXISTS auth_transfers_expires_at_idx ON auth_transfers (expires_at)`;

const rows = await sql`SELECT count(*)::int AS total FROM auth_transfers`;
console.log(`Tabel auth_transfers siap. Total baris: ${rows[0]?.total ?? 0}.`);
