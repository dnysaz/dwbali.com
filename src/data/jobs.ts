export interface Job {
  id: string;
  title: string;
  category: string;
  area: string;
  employer: string;
  employerType: string;
  date: string;
  shift: string;
  rate: string;
  rateValue: number;
  benefits: string[];
  quota: number;
  verified: boolean;
  posted: string;
  description: string;
  requirements: string[];
  whatsapp: string;
  slug?: string;
  imageSrc?: string;
}

export const areas = [
  'Canggu',
  'Seminyak',
  'Ubud',
  'Uluwatu',
  'Nusa Dua',
  'Sanur',
  'Kuta',
  'Denpasar',
];

export const categories = [
  'Housekeeping',
  'F&B',
  'Front Office',
  'Kitchen',
  'Spa',
  'Event',
  'Transport',
];

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
