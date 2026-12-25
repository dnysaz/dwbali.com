// Data dummy produk digital. Nanti bisa diganti dengan data dari database.
export interface ProductReview {
  name: string;
  text: string;
}

export interface Product {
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
  featured?: boolean;
  icon: 'file' | 'chat' | 'check-circle' | 'shield';
  image: string;
  rating: number;
  reviewCount: number;
  reviews: ProductReview[];
  downloadUrl?: string;
}

export const products: Product[] = [
  {
    slug: 'template-cv-premium',
    title: 'Template CV Premium Hospitality',
    shortDesc: 'Template CV siap pakai untuk posisi hotel, villa, restoran, dan beach club.',
    description:
      'Template CV siap pakai yang dirancang untuk posisi hotel, villa, restoran, beach club, dan event. Tinggal isi data diri, rapi, dan mudah dibaca rekruter.',
    category: 'Template',
    price: 25000,
    originalPrice: 40000,
    format: 'Microsoft Word + PDF',
    features: [
      '2 pilihan desain CV yang bersih dan profesional',
      'Sudah disesuaikan untuk pengalaman hospitality',
      'Panduan singkat cara mengisi dan menyesuaikan posisi',
      'Bisa dipakai untuk bahasa Indonesia dan Inggris',
      'File bisa diedit ulang sesuai data diri',
    ],
    badge: 'Terlaris',
    featured: true,
    icon: 'file',
    image: '/images/products/template-cv-premium.jpg',
    rating: 4,
    reviewCount: 28,
    reviews: [
      { name: 'Ayu P.', text: 'Tampilannya rapi dan mudah diisi. Langsung saya pakai kirim ke beberapa hotel.' },
      { name: 'Made S.', text: 'Bagus, ada panduan singkatnya jadi tidak bingung bagian mana yang diubah.' },
    ],
  },
  {
    slug: 'template-cover-letter-premium',
    title: 'Template Cover Letter Premium',
    shortDesc: 'Template surat lamaran personal untuk bahasa Indonesia dan Inggris.',
    description:
      'Template surat lamaran yang personal dan mudah disesuaikan dengan posisi serta usaha yang kamu tuju. Tidak terdengar seperti hasil salin tempel.',
    category: 'Template',
    price: 25000,
    originalPrice: 40000,
    format: 'Microsoft Word + PDF',
    features: [
      '2 versi: bahasa Indonesia dan bahasa Inggris',
      'Struktur pembuka, isi, dan penutup yang jelas',
      'Contoh kalimat untuk posisi daily worker dan staf tetap',
      'Panduan singkat cara menyesuaikan surat per lamaran',
    ],
    icon: 'file',
    image: '/images/products/template-cover-letter-premium.jpg',
    rating: 4,
    reviewCount: 19,
    reviews: [
      { name: 'Komang D.', text: 'Suratnya enak dibaca dan tidak kaku. Versi Inggrisnya membantu banget.' },
      { name: 'Putu R.', text: 'Simpel, tinggal ganti posisi dan nama usaha. Harganya juga masuk akal.' },
    ],
  },
  {
    slug: 'paket-cv-cover-letter',
    title: 'Paket Template CV + Cover Letter',
    shortDesc: 'Paket hemat template CV dan cover letter sekaligus.',
    description:
      'Paket hemat berisi Template CV Premium dan Template Cover Letter Premium sekaligus. Cocok kalau kamu sedang siap-siap melamar kerja.',
    category: 'Paket',
    price: 45000,
    originalPrice: 50000,
    format: 'Microsoft Word + PDF',
    features: [
      'Template CV Premium Hospitality',
      'Template Cover Letter Premium (ID & EN)',
      'Panduan pengisian CV dan surat lamaran',
      'Hemat dibanding beli terpisah',
    ],
    badge: 'Hemat',
    icon: 'check-circle',
    image: '/images/products/paket-cv-cover-letter.svg',
    rating: 4,
    reviewCount: 15,
    reviews: [
      { name: 'Ni Luh A.', text: 'Paketnya lengkap, jadi satu kali beli sudah siap untuk CV dan surat lamaran.' },
      { name: 'Wayan G.', text: 'Lebih hemat dan tinggal isi data. Recommended untuk yang baru mulai melamar.' },
    ],
  },
  {
    slug: 'ebook-panduan-interview',
    title: 'Ebook Panduan Interview Hospitality',
    shortDesc: 'Panduan persiapan interview kerja di hotel, villa, restoran, dan beach club.',
    description:
      'Panduan praktis menghadapi interview kerja di hotel, villa, restoran, dan beach club. Mulai dari persiapan, pertanyaan yang sering muncul, sampai cara menjawabnya.',
    category: 'Ebook',
    price: 35000,
    format: 'PDF',
    features: [
      'Daftar pertanyaan interview yang sering ditanyakan',
      'Contoh jawaban untuk posisi daily worker dan staf',
      'Tips penampilan, sikap, dan bahasa tubuh',
      'Panduan wawancara online dan tatap muka',
    ],
    badge: 'Baru',
    icon: 'chat',
    image: '/images/products/ebook-panduan-interview.svg',
    rating: 4,
    reviewCount: 12,
    reviews: [
      { name: 'Dewa K.', text: 'Isinya praktis, banyak contoh jawaban yang bisa langsung dipakai.' },
      { name: 'Eka S.', text: 'Membantu saya lebih siap waktu interview di salah satu villa.' },
    ],
  },
  {
    slug: 'panduan-melamar-kerja-hotel',
    title: 'Panduan Melamar Kerja ke Hotel & Villa',
    shortDesc: 'Langkah praktis mencari dan melamar kerja di hotel serta villa di Bali.',
    description:
      'Langkah praktis mencari, memilih, dan melamar kerja di hotel serta villa di Bali, dari membaca Info DW sampai menindaklanjuti lamaran.',
    category: 'Ebook',
    price: 29000,
    format: 'PDF',
    features: [
      'Cara memilih Info DW yang layak dilamar',
      'Etika menghubungi pemberi Info DW lewat WhatsApp dan email',
      'Daftar kesalahan umum pelamar yang perlu dihindari',
      'Tanda bahaya lowongan palsu dan cara melaporkannya',
    ],
    icon: 'shield',
    image: '/images/products/panduan-melamar-kerja-hotel.jpg',
    rating: 4,
    reviewCount: 9,
    reviews: [
      { name: 'Sinta M.', text: 'Banyak tips yang belum terpikir sebelumnya, terutama soal etika chat ke HRD.' },
      { name: 'Agus W.', text: 'Bagus untuk yang baru pertama kali cari kerja di bidang hospitality.' },
    ],
  },
  {
    slug: 'checklist-lamaran-kerja',
    title: 'Checklist Lamaran Kerja Praktis',
    shortDesc: 'Checklist sebelum dan sesudah mengirim lamaran agar tidak ada yang terlewat.',
    description:
      'Checklist sebelum mengirim lamaran agar tidak ada yang terlewat: CV, surat lamaran, portofolio, sampai tindak lanjut setelah melamar.',
    category: 'Panduan',
    price: 9000,
    format: 'PDF',
    features: [
      'Checklist persiapan sebelum mengirim lamaran',
      'Cek kelengkapan CV dan cover letter',
      'Panduan singkat tindak lanjut setelah melamar',
      'Bisa dicetak atau disimpan di HP',
    ],
    icon: 'check-circle',
    image: '/images/products/checklist-lamaran-kerja.svg',
    rating: 4,
    reviewCount: 8,
    reviews: [
      { name: 'Luh P.', text: 'Cocok buat ditempel di meja, jadi ingat apa saja yang harus disiapkan.' },
      { name: 'Bagus I.', text: 'Murah dan berguna, terutama bagian tindak lanjut setelah melamar.' },
    ],
  },
  {
    slug: 'template-cv-gratis',
    title: 'Template CV Simpel — Gratis',
    shortDesc: 'Template CV dasar siap pakai. Gratis, tinggal unduh dan isi.',
    description:
      'Template CV simpel dalam format PDF yang bisa langsung kamu isi dan jadikan contoh. Cocok untuk kamu yang baru pertama kali membuat CV atau ingin punya format dasar yang rapi.',
    category: 'Gratis',
    price: 0,
    format: 'PDF',
    features: [
      'Format CV simpel dan rapi',
      'Urutan bagian yang jelas: data diri, pengalaman, pendidikan, keahlian',
      'Contoh kalimat untuk mengisi tiap bagian',
      'Bisa langsung dicetak atau dijadikan acuan',
    ],
    badge: 'Gratis',
    icon: 'file',
    image: '/images/products/template-cv-gratis.svg',
    rating: 4,
    reviewCount: 56,
    reviews: [
      { name: 'Rina W.', text: 'Gratis tapi berguna. Saya pakai sebagai contoh waktu bikin CV pertama.' },
      { name: 'Yoga A.', text: 'Formatnya simpel dan mudah dipahami. Terima kasih sudah dibuat gratis.' },
    ],
    downloadUrl: '/downloads/template-cv-gratis.pdf',
  },
];
