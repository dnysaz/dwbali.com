import { and, asc, eq, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { productEvents, products, type ProductRow } from '../db/schema';

export interface Product {
  id: number;
  slug: string;
  title: string;
  shortDesc: string;
  description: string;
  category: string;
  price: number;
  originalPrice?: number;
  format: string;
  features: string[];
  badge?: string;
  featured: boolean;
  icon: string;
  image: string;
  rating: number;
  reviewCount: number;
  downloadUrl?: string;
  viewCount: number;
  downloadCount: number;
  status: 'active' | 'draft';
}

export function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    shortDesc: row.shortDesc,
    description: row.description,
    category: row.category,
    price: row.price,
    originalPrice: row.originalPrice ?? undefined,
    format: row.format,
    features: row.features ?? [],
    badge: row.badge ?? undefined,
    featured: row.featured,
    icon: row.icon,
    image: row.image,
    rating: row.rating,
    reviewCount: row.reviewCount,
    downloadUrl: row.downloadUrl ?? undefined,
    viewCount: row.viewCount,
    downloadCount: row.downloadCount,
    status: row.status === 'draft' ? 'draft' : 'active',
  };
}

// Produk aktif untuk halaman publik (/produk).
export async function getProducts(): Promise<Product[]> {
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.status, 'active'))
    .orderBy(asc(products.id));
  return rows.map(mapProduct);
}

// Semua produk termasuk draft untuk halaman admin.
export async function getAllProducts(): Promise<Product[]> {
  const rows = await db
    .select()
    .from(products)
    .orderBy(asc(products.id));
  return rows.map((row) => ({
    ...mapProduct(row),
    viewCount: row.viewCount,
    downloadCount: row.downloadCount,
  }));
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.status, 'active')))
    .limit(1);
  return row ? mapProduct(row) : null;
}

export async function incrementProductView(id: number): Promise<void> {
  await db
    .update(products)
    .set({ viewCount: sql`${products.viewCount} + 1` })
    .where(eq(products.id, id));
  try {
    await db.insert(productEvents).values({ productId: id, eventType: 'view' });
  } catch {
    // Logging event tidak boleh menggagalkan render halaman.
  }
}

export async function incrementProductDownload(slug: string): Promise<void> {
  const [row] = await db
    .update(products)
    .set({ downloadCount: sql`${products.downloadCount} + 1` })
    .where(and(eq(products.slug, slug), eq(products.status, 'active')))
    .returning({ id: products.id });
  if (!row) return;
  try {
    await db.insert(productEvents).values({ productId: row.id, eventType: 'download' });
  } catch {
    // Logging event tidak boleh menggagalkan unduhan.
  }
}
