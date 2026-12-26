import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

// Catatan: data usaha di Info DW saat ini denormalized di `info_dw`
// (employerName, employerType, whatsapp, email). Tabel `employers` dan
// `info_dw.employerId` disimpan untuk kompatibilitas/schema lama, bukan
// sumber data aktif. `otp_codes` juga tidak dipakai oleh alur login Google.
export const employers = pgTable('employers', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 160 }).notNull(),
  type: varchar('type', { length: 60 }).notNull(),
  whatsapp: varchar('whatsapp', { length: 32 }),
  email: varchar('email', { length: 160 }),
  verified: boolean('verified').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const infoDw = pgTable('info_dw', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 180 }).notNull().unique(),
  code: varchar('code', { length: 20 }).notNull().unique(),
  title: varchar('title', { length: 180 }).notNull(),
  category: varchar('category', { length: 60 }).notNull(),
  area: varchar('area', { length: 80 }).notNull(),
  address: text('address').default('').notNull(),
  mapsUrl: varchar('maps_url', { length: 500 }).default('').notNull(),
  employerId: integer('employer_id').references(() => employers.id),
  employerName: varchar('employer_name', { length: 160 }).notNull(),
  employerType: varchar('employer_type', { length: 60 }).notNull(),
  workDate: varchar('work_date', { length: 60 }).notNull(),
  shift: varchar('shift', { length: 60 }).notNull(),
  rate: integer('rate').notNull(),
  quota: integer('quota').default(1).notNull(),
  benefits: jsonb('benefits').$type<string[]>().default([]).notNull(),
  requirements: jsonb('requirements').$type<string[]>().default([]).notNull(),
  description: text('description').notNull(),
  imageKey: varchar('image_key', { length: 255 }),
  whatsapp: varchar('whatsapp', { length: 32 }),
  email: varchar('email', { length: 160 }),
  ownerEmail: varchar('owner_email', { length: 160 }),
  status: varchar('status', { length: 20 }).default('pending').notNull(),
  rejectionReason: text('rejection_reason'),
  verifiedAt: timestamp('verified_at'),
  postedAt: timestamp('posted_at').defaultNow().notNull(),
  viewCount: integer('view_count').default(0).notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 160 }).notNull().unique(),
  name: varchar('name', { length: 160 }),
  picture: text('picture'),
  // 'active' | 'suspended' — akun suspend tidak bisa login / memakai fitur dashboard.
  status: varchar('status', { length: 20 }).default('active').notNull(),
  // Dinaikkan saat logout agar JWT lama tidak bisa dipakai lagi.
  sessionVersion: integer('session_version').default(0).notNull(),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const otpCodes = pgTable('otp_codes', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 160 }).notNull(),
  code: varchar('code', { length: 8 }).notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rateLimits = pgTable('rate_limits', {
  key: varchar('key', { length: 255 }).primaryKey(),
  count: integer('count').notNull(),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
});

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  infoDwId: integer('info_dw_id').references(() => infoDw.id),
  // Snapshot iklan agar laporan tetap terbaca walau Info DW sudah dihapus.
  jobTitle: varchar('job_title', { length: 180 }),
  jobSlug: varchar('job_slug', { length: 180 }),
  // Identitas pelapor otomatis diisi dari sesi jika sedang login.
  reporterEmail: varchar('reporter_email', { length: 160 }),
  reporterName: varchar('reporter_name', { length: 160 }),
  reason: text('reason').notNull(),
  contact: varchar('contact', { length: 160 }),
  // 'pending' | 'resolved' — laporan yang sudah ditindaklanjuti admin.
  status: varchar('status', { length: 20 }).default('pending').notNull(),
  // 'rejected' (Info DW ditolak) | 'ignored' (laporan diabaikan).
  resolution: varchar('resolution', { length: 20 }),
  resolvedAt: timestamp('resolved_at'),
  resolvedBy: varchar('resolved_by', { length: 160 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Produk digital. File produk disimpan di luar aplikasi (link Google Drive),
// gambar cover disimpan di object storage lewat /api/image?kind=product.
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 180 }).notNull().unique(),
  title: varchar('title', { length: 180 }).notNull(),
  shortDesc: text('short_desc').notNull(),
  description: text('description').notNull(),
  category: varchar('category', { length: 60 }).notNull(),
  price: integer('price').default(0).notNull(),
  originalPrice: integer('original_price'),
  format: varchar('format', { length: 120 }).notNull(),
  features: jsonb('features').$type<string[]>().default([]).notNull(),
  badge: varchar('badge', { length: 60 }),
  featured: boolean('featured').default(false).notNull(),
  icon: varchar('icon', { length: 30 }).default('file').notNull(),
  image: text('image').notNull(),
  rating: integer('rating').default(4).notNull(),
  reviewCount: integer('review_count').default(0).notNull(),
  downloadUrl: text('download_url'),
  viewCount: integer('view_count').default(0).notNull(),
  downloadCount: integer('download_count').default(0).notNull(),
  // 'active' (tampil di /produk) | 'draft' (disimpan admin, belum tampil).
  status: varchar('status', { length: 20 }).default('active').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Event view/download produk per kejadian agar grafik admin bisa menampilkan tren harian.
export const productEvents = pgTable('product_events', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  // 'view' | 'download'
  eventType: varchar('event_type', { length: 20 }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Pembelian produk digital. Pembayaran hanya lewat QRIS Midtrans.
export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderId: varchar('order_id', { length: 80 }).notNull().unique(),
  userEmail: varchar('user_email', { length: 160 }).notNull(),
  productId: integer('product_id').notNull(),
  productSlug: varchar('product_slug', { length: 180 }).notNull(),
  productTitle: varchar('product_title', { length: 180 }).notNull(),
  amount: integer('amount').notNull(),
  // 'pending' | 'paid' | 'expired' | 'failed' | 'refunded'
  status: varchar('status', { length: 20 }).default('pending').notNull(),
  paymentType: varchar('payment_type', { length: 20 }).default('qris').notNull(),
  transactionId: varchar('transaction_id', { length: 80 }),
  qrUrl: text('qr_url'),
  snapToken: text('snap_token'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  refundedAt: timestamp('refunded_at', { withTimezone: true }),
  downloadExpiresAt: timestamp('download_expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Transfer sesi sekali pakai dari browser/in-app browser (OAuth Google)
// ke PWA standalone iOS yang punya cookie jar terpisah dari Safari.
export const authTransfers = pgTable('auth_transfers', {
  id: varchar('id', { length: 64 }).primaryKey(),
  // Kosong berarti sesi dihapus (mis. akun ditangguhkan).
  token: text('token').notNull(),
  next: varchar('next', { length: 500 }).default('').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// State OAuth sekali pakai. Nonce dihapus saat callback untuk mencegah replay/login CSRF.
export const oauthStates = pgTable('oauth_states', {
  nonce: varchar('nonce', { length: 64 }).primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// Kunci singkat per (user, produk) agar dua request checkout bersamaan tidak membuat dua tagihan.
export const checkoutLocks = pgTable('checkout_locks', {
  key: varchar('key', { length: 220 }).primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

// Jejak audit aksi admin (moderasi, user, produk, rekonsiliasi).
export const adminAuditLogs = pgTable('admin_audit_logs', {
  id: serial('id').primaryKey(),
  adminEmail: varchar('admin_email', { length: 160 }).notNull(),
  action: varchar('action', { length: 80 }).notNull(),
  targetType: varchar('target_type', { length: 60 }),
  targetId: varchar('target_id', { length: 120 }),
  summary: text('summary'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export type Employer = typeof employers.$inferSelect;
export type InfoDw = typeof infoDw.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
export type ProductEventRow = typeof productEvents.$inferSelect;
