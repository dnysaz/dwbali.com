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
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 160 }).notNull().unique(),
  name: varchar('name', { length: 160 }),
  picture: text('picture'),
  // 'active' | 'suspended' — akun suspend tidak bisa login / memakai fitur dashboard.
  status: varchar('status', { length: 20 }).default('active').notNull(),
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

export type Employer = typeof employers.$inferSelect;
export type InfoDw = typeof infoDw.$inferSelect;
