import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { infoDw, type InfoDw } from '../db/schema';
import type { Job } from '../data/jobs';

// Empat status Info DW: aktif (tampil di publik), menunggu persetujuan, ditolak, draft.
export const JOB_STATUSES = ['active', 'pending', 'rejected', 'draft'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  active: 'Aktif',
  pending: 'Menunggu persetujuan',
  rejected: 'Ditolak',
  draft: 'Draft',
};

export function normalizeStatus(status: string): JobStatus {
  if (status === 'verified') return 'active';
  return (JOB_STATUSES as readonly string[]).includes(status) ? (status as JobStatus) : 'pending';
}

export function statusLabel(status: string): string {
  return JOB_STATUS_LABELS[normalizeStatus(status)];
}

export const CATEGORY_IMAGES: Record<string, string> = {
  Housekeeping: '/images/housekeeping.jpg',
  'F&B': '/images/fb.jpg',
  'Front Office': '/images/front-office.jpg',
  Kitchen: '/images/kitchen.jpg',
  Spa: '/images/spa.jpg',
  Event: '/images/event.jpg',
  Transport: '/images/transport.jpg',
};

export function categoryImage(category: string): string {
  return CATEGORY_IMAGES[category] || '/images/housekeeping.jpg';
}

export function formatLongDate(value: Date): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(value);
}

export function formatWorkDate(value: string): string {
  const format = (part: string) => {
    const d = new Date(`${part}T00:00:00`);
    if (Number.isNaN(d.getTime())) return part;
    return formatLongDate(d);
  };
  return value
    .split(' s/d ')
    .map((part) => format(part.trim()))
    .join(' s/d ');
}

// Gambar default Info DW jika pengguna tidak mengunggah gambar.
export const DEFAULT_JOB_IMAGE = '/images/info-dw-default.svg';

export function jobImageSrc(row: Pick<InfoDw, 'imageKey' | 'category'>): string {
  if (row.imageKey) return `/api/image?key=${encodeURIComponent(row.imageKey)}`;
  return DEFAULT_JOB_IMAGE;
}

export function toJobCard(row: InfoDw): Job {
  return {
    id: row.slug,
    slug: row.slug,
    title: row.title,
    category: row.category,
    area: row.area,
    employer: row.employerName,
    employerType: row.employerType,
    date: formatWorkDate(row.workDate),
    shift: row.shift,
    rate: `Rp${Number(row.rate).toLocaleString('id-ID')} / hari`,
    rateValue: row.rate,
    benefits: row.benefits ?? [],
    quota: row.quota,
    verified: normalizeStatus(row.status) === 'active',
    posted: formatLongDate(row.postedAt),
    description: row.description,
    requirements: row.requirements ?? [],
    whatsapp: row.whatsapp ?? '',
    imageSrc: jobImageSrc(row),
  };
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomCodePart(length = 4): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = '';
  for (const byte of bytes) out += CODE_CHARS[byte % CODE_CHARS.length];
  return out;
}

// ID Info DW: DW-XXXX-00001 (4 huruf/angka acak + nomor urut 5 digit).
export async function generateInfoDwCode(): Promise<string> {
  const [row] = await db
    .select({
      max: sql<number>`coalesce(max(case when ${infoDw.code} ~ '^DW-[A-Z0-9]{4}-[0-9]{5}$' then right(${infoDw.code}, 5)::int end), 0)`,
    })
    .from(infoDw);
  const next = Number(row?.max ?? 0) + 1;
  return `DW-${randomCodePart(4)}-${String(next).padStart(5, '0')}`;
}

export async function getActiveJobs(limit?: number): Promise<InfoDw[]> {
  const query = db
    .select()
    .from(infoDw)
    .where(eq(infoDw.status, 'active'))
    .orderBy(desc(infoDw.postedAt));
  return limit ? query.limit(limit) : query;
}

export async function getActiveJobStats(): Promise<{ count: number; employerCount: number; minRate: number }> {
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
      employerCount: sql<number>`count(distinct lower(${infoDw.employerName}))::int`,
      minRate: sql<number>`coalesce(min(${infoDw.rate}), 0)::int`,
    })
    .from(infoDw)
    .where(eq(infoDw.status, 'active'));
  return {
    count: Number(row?.count ?? 0),
    employerCount: Number(row?.employerCount ?? 0),
    minRate: Number(row?.minRate ?? 0),
  };
}
