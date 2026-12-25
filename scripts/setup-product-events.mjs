// Buat tabel product_events untuk log view/download produk (grafik admin).
// Jalankan: node scripts/setup-product-events.mjs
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
  CREATE TABLE IF NOT EXISTS product_events (
    id serial PRIMARY KEY,
    product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    event_type varchar(20) NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL
  )
`;

await sql`CREATE INDEX IF NOT EXISTS product_events_type_created_idx ON product_events (event_type, created_at)`;
await sql`CREATE INDEX IF NOT EXISTS product_events_product_idx ON product_events (product_id)`;

const rows = await sql`SELECT count(*)::int AS total FROM product_events`;
console.log(`Tabel product_events siap. Total event: ${rows[0]?.total ?? 0}.`);
