// Buat tabel products dan isi data dummy awal.
// Jalankan: npm run seed:products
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
  CREATE TABLE IF NOT EXISTS products (
    id serial PRIMARY KEY,
    slug varchar(180) NOT NULL UNIQUE,
    title varchar(180) NOT NULL,
    short_desc text NOT NULL,
    description text NOT NULL,
    category varchar(60) NOT NULL,
    price integer DEFAULT 0 NOT NULL,
    original_price integer,
    format varchar(120) NOT NULL,
    features jsonb DEFAULT '[]'::jsonb NOT NULL,
    badge varchar(60),
    featured boolean DEFAULT false NOT NULL,
    icon varchar(30) DEFAULT 'file' NOT NULL,
    image text NOT NULL,
    rating integer DEFAULT 4 NOT NULL,
    review_count integer DEFAULT 0 NOT NULL,
    download_url text,
    view_count integer DEFAULT 0 NOT NULL,
    download_count integer DEFAULT 0 NOT NULL,
    status varchar(20) DEFAULT 'active' NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL
  )
`;

await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS status varchar(20) DEFAULT 'active' NOT NULL`;
await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS view_count integer DEFAULT 0 NOT NULL`;
await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS download_count integer DEFAULT 0 NOT NULL`;

const { products } = await import('../src/data/products.ts');

let inserted = 0;
for (const p of products) {
  const result = await sql`
    INSERT INTO products (
      slug, title, short_desc, description, category, price, original_price,
      format, features, badge, featured, icon, image, rating, review_count, download_url
    ) VALUES (
      ${p.slug}, ${p.title}, ${p.shortDesc}, ${p.description}, ${p.category},
      ${p.price}, ${p.originalPrice ?? null}, ${p.format}, ${JSON.stringify(p.features)}::jsonb,
      ${p.badge ?? null}, ${Boolean(p.featured)}, ${p.icon}, ${p.image},
      ${p.rating}, ${p.reviewCount}, ${p.downloadUrl ?? null}
    )
    ON CONFLICT (slug) DO NOTHING
    RETURNING id
  `;
  inserted += result.length;
}

const rows = await sql`SELECT count(*)::int AS total FROM products`;
console.log(`Tabel products siap. Produk baru dimasukkan: ${inserted}. Total produk di DB: ${rows[0]?.total ?? 0}.`);
