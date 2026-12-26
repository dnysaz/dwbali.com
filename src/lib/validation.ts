import { z } from 'zod';

const requiredText = (label: string, max: number) =>
  z.string().trim().min(1, `${label} wajib diisi.`).max(max, `${label} maksimal ${max} karakter.`);

const optionalText = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter.`).optional().default('');

const listField = (label: string) =>
  z.array(z.string().trim().min(1).max(120)).max(20, `${label} maksimal 20 item.`).optional().default([]);

export const jobPublishSchema = z
  .object({
    title: requiredText('Judul', 180),
    employer: requiredText('Nama usaha', 160),
    type: requiredText('Jenis usaha', 60),
    category: requiredText('Posisi', 60),
    area: requiredText('Area', 80),
    address: requiredText('Alamat', 500),
    mapsUrl: optionalText(500).refine(
      (value) => !value || /^https?:\/\/\S+$/i.test(value),
      'Link Google Maps harus diawali http:// atau https://.'
    ),
    date: requiredText('Tanggal mulai', 60),
    dateEnd: optionalText(60),
    shift: requiredText('Jam kerja', 60),
    rate: z.coerce.number().positive('Rate per hari harus berupa angka lebih dari 0.'),
    quota: z.coerce.number().int().min(1, 'Jumlah orang minimal 1.'),
    benefits: listField('Benefit'),
    requirements: listField('Persyaratan'),
    description: requiredText('Deskripsi', 4000),
    whatsapp: requiredText('Nomor WhatsApp', 32),
    email: z.string().trim().email('Format email tidak valid.').max(160),
    agree: z.literal('on', { error: 'Centang persetujuan kebijakan privasi dulu.' }),
  })
  .refine((data) => !data.dateEnd || data.dateEnd >= data.date, {
    message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
    path: ['dateEnd'],
  });

export const jobDraftSchema = z.object({
  title: optionalText(180),
  employer: optionalText(160),
  type: optionalText(60),
  category: optionalText(60),
  area: optionalText(80),
  address: optionalText(500),
  mapsUrl: optionalText(500).refine(
    (value) => !value || /^https?:\/\/\S+$/i.test(value),
    'Link Google Maps harus diawali http:// atau https://.'
  ),
  date: optionalText(60),
  dateEnd: optionalText(60),
  shift: optionalText(60),
  rate: z.coerce.number().finite().nonnegative().catch(0),
  quota: z.coerce.number().int().min(1).catch(1),
  benefits: listField('Benefit'),
  requirements: listField('Persyaratan'),
  description: optionalText(4000),
  whatsapp: optionalText(32),
  email: optionalText(160),
  agree: z.string().optional(),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Data tidak valid.';
}
