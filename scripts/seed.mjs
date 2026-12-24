// Seeder Info DW untuk akun test danayasa2@gmail.com.
// Jalankan: npm run seed
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
config();

const OWNER = 'danayasa2@gmail.com';
const TOTAL = 30;
const ACTIVE_TOTAL = 25;

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diset.');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

const slugify = (value) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const combos = [
  ['Housekeeping Villa (Daily)', 'Housekeeping', 'Canggu', 'Villa Sari Purnama', 'Villa'],
  ['Waiter / Waitress Shift Pagi', 'F&B', 'Seminyak', 'Kopi & Pagi Seminyak', 'Restoran / Café'],
  ['Front Office / Resepsionis', 'Front Office', 'Ubud', 'Ubud Canopy Retreat', 'Hotel'],
  ['Steward / Kitchen Helper', 'Kitchen', 'Kuta', 'Kuta Sunrise Hotel', 'Hotel'],
  ['Spa Therapist', 'Spa', 'Seminyak', 'Saka Wellness Spa', 'Spa'],
  ['Crew Event Wedding', 'Event', 'Uluwatu', 'Bali Cliff Events', 'Event Organizer'],
  ['Driver Tour (Mobil Manual)', 'Transport', 'Denpasar', 'Bali Santai Trans', 'Transport'],
  ['Room Attendant', 'Housekeeping', 'Nusa Dua', 'Grand Bay Resort', 'Hotel'],
  ['Bartender Shift Sore', 'F&B', 'Canggu', 'Batu Bolong Beach Club', 'Beach Club'],
  ['Night Audit Staff', 'Front Office', 'Sanur', 'Sanur Beach Hotel', 'Hotel'],
  ['Commis Chef (Daily)', 'Kitchen', 'Sanur', 'La Taverna Sanur', 'Restoran / Café'],
  ['Spa Receptionist', 'Spa', 'Ubud', 'Ubud Spa House', 'Spa'],
  ['Event Setup Crew', 'Event', 'Denpasar', 'Denpasar Event Crew', 'Event Organizer'],
  ['Public Area Attendant', 'Housekeeping', 'Uluwatu', 'Pantai Selatan Villas', 'Villa'],
  ['Barista / Café Crew', 'F&B', 'Ubud', 'Seni Kopi Ubud', 'Restoran / Café'],
  ['Guest Relation Officer', 'Front Office', 'Nusa Dua', 'Nusa Dua Beach Hotel', 'Hotel'],
  ['Kitchen Helper', 'Kitchen', 'Canggu', 'The Shanti Villas', 'Villa'],
  ['Pastry Helper', 'Kitchen', 'Seminyak', 'Villa Kunti Seminyak', 'Villa'],
  ['Usher Event', 'Event', 'Kuta', 'Kuta Beach Club', 'Beach Club'],
  ['Laundry Attendant', 'Housekeeping', 'Seminyak', 'Villa Kunti Seminyak', 'Villa'],
  ['Banquet Crew', 'F&B', 'Nusa Dua', 'Grand Bay Resort', 'Hotel'],
  ['Host / Hostess', 'F&B', 'Sanur', 'Sanur Beach Hotel', 'Hotel'],
  ['Spa Therapist (Hari Libur)', 'Spa', 'Nusa Dua', 'Mulia Spa Nusa Dua', 'Spa'],
  ['Driver Operasional', 'Transport', 'Kuta', 'Bali Santai Trans', 'Transport'],
  ['Pool Attendant', 'Housekeeping', 'Uluwatu', 'Uluwatu Cliff Resort', 'Hotel'],
  ['Waiter / Waitress', 'F&B', 'Uluwatu', 'Uluwatu Cliff Resort', 'Hotel'],
  ['Front Office Staff', 'Front Office', 'Canggu', 'Villa Sari Purnama', 'Villa'],
  ['Kitchen Helper', 'Kitchen', 'Kuta', 'Warung Renon Café', 'Restoran / Café'],
  ['Spa Therapist', 'Spa', 'Kuta', 'Kuta Sunrise Hotel', 'Hotel'],
  ['Event Runner', 'Event', 'Ubud', 'Bali Cliff Events', 'Event Organizer'],
];

const shiftsByCategory = {
  Housekeeping: ['08.00 – 15.00', '09.00 – 16.00'],
  'F&B': ['07.00 – 14.00', '15.00 – 22.00'],
  'Front Office': ['07.00 – 15.00', '15.00 – 23.00', '23.00 – 07.00'],
  Kitchen: ['09.00 – 16.00', '10.00 – 18.00'],
  Spa: ['09.00 – 17.00', '10.00 – 18.00'],
  Event: ['13.00 – 22.00', '10.00 – 18.00'],
  Transport: ['08.00 – 17.00', '09.00 – 18.00'],
};

const benefitsByCategory = {
  Housekeeping: ['Makan siang', 'Transport'],
  'F&B': ['Makan', 'Tip bersama'],
  'Front Office': ['Makan siang', 'Seragam'],
  Kitchen: ['Makan', 'Transport'],
  Spa: ['Makan', 'Komisi tambahan'],
  Event: ['Makan', 'Transport', 'Seragam'],
  Transport: ['BBM ditanggung', 'Makan'],
};

const requirementsByCategory = {
  Housekeeping: ['Berpengalaman housekeeping villa/hotel', 'Rapi & teliti', 'Bisa bahasa Inggris dasar'],
  'F&B': ['Pengalaman F&B minimal 6 bulan', 'Sopan & cepat', 'Bisa kerja tim'],
  'Front Office': ['Bahasa Inggris lancar', 'Pengalaman front office hotel/villa', 'Komputer dasar'],
  Kitchen: ['Pengalaman dapur restoran', 'Bisa follow resep', 'Higienis'],
  Spa: ['Sertifikat spa/terapis', 'Pengalaman treatment', 'Bahasa Inggris dasar'],
  Event: ['Bisa kerja fleksibel', 'Penampilan rapi', 'Pengalaman event lebih baik'],
  Transport: ['SIM B aktif', 'Bahasa Inggris dasar', 'Akrab dengan jalan Bali'],
};

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function formatRupiah(value) {
  return `Rp${value.toLocaleString('id-ID')}`;
}

const now = new Date();
const rows = [];
const usedSlugs = new Set();

for (let i = 0; i < combos.length; i++) {
  const [title, category, area, employer, employerType] = combos[i];
  const shifts = shiftsByCategory[category];
  const shift = shifts[i % shifts.length];
  const rate = 105000 + (i % 8) * 12000;
  const quota = 1 + (i % 4);
  const start = new Date(now);
  start.setDate(start.getDate() + 1 + (i % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + (i % 2));
  const workDate = `${isoDate(start)} s/d ${isoDate(end)}`;
  const status = i < ACTIVE_TOTAL ? 'active' : 'pending';
  const postedAt = new Date(now.getTime() - i * 3 * 60 * 60 * 1000);

  let slug = `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`;
  while (usedSlugs.has(slug)) {
    slug = `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`;
  }
  usedSlugs.add(slug);

  rows.push({
    slug,
    title,
    category,
    area,
    address: `Jl. ${area} No. ${1 + (i % 50)}, ${area}, Badung, Bali`,
    mapsUrl: '',
    employerName: employer,
    employerType,
    workDate,
    shift,
    rate,
    quota,
    benefits: benefitsByCategory[category],
    requirements: requirementsByCategory[category],
    description: `${employer} di ${area} membuka kesempatan daily worker untuk posisi ${title}. Jadwal kerja ${shift} dengan upah ${formatRupiah(rate)} per hari. Lingkungan kerja hospitality, SOP jelas, dan cocok untuk Anda yang siap bekerja tepat waktu.`,
    whatsapp: `62812${String(30000000 + i * 7919).slice(0, 8)}`,
    email: `info@${slugify(employer).replace(/-/g, '')}.com`,
    ownerEmail: OWNER,
    status,
    verifiedAt: status === 'active' ? postedAt : null,
    postedAt,
  });
}

// Hapus data lowongan milik akun test beserta laporan terkait.
await sql`delete from reports where info_dw_id in (select id from info_dw where owner_email = ${OWNER})`;
const deleted = await sql`delete from info_dw where owner_email = ${OWNER} returning id`;
console.log(`Hapus ${deleted.length} lowongan lama milik ${OWNER}.`);

const codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codePart = () => {
  let out = '';
  for (let i = 0; i < 4; i++) out += codeChars[Math.floor(Math.random() * codeChars.length)];
  return out;
};
const [maxRow] = await sql`
  select coalesce(max(case when code ~ '^DW-[A-Z0-9]{4}-[0-9]{5}$' then right(code, 5)::int end), 0)::int as max
  from info_dw
`;
let seq = maxRow?.max ?? 0;

for (const row of rows) {
  seq += 1;
  const code = `DW-${codePart()}-${String(seq).padStart(5, '0')}`;
  await sql`
    insert into info_dw (
      slug, code, title, category, area, address, maps_url, employer_name, employer_type,
      work_date, shift, rate, quota, benefits, requirements, description,
      whatsapp, email, owner_email, status, verified_at, posted_at
    ) values (
      ${row.slug}, ${code}, ${row.title}, ${row.category}, ${row.area}, ${row.address}, ${row.mapsUrl},
      ${row.employerName}, ${row.employerType}, ${row.workDate}, ${row.shift}, ${row.rate},
      ${row.quota}, ${JSON.stringify(row.benefits)}::jsonb, ${JSON.stringify(row.requirements)}::jsonb,
      ${row.description}, ${row.whatsapp}, ${row.email}, ${row.ownerEmail}, ${row.status},
      ${row.verifiedAt}, ${row.postedAt}
    )
  `;
}

const summary = await sql`select status, count(*)::int as total from info_dw where owner_email = ${OWNER} group by status order by status`;
console.log(`Seeder selesai. Total lowongan ${OWNER}:`, summary);
