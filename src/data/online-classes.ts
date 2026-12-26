export interface OnlineClass {
  slug: string;
  title: string;
  price: string;
  paymentNote: string;
  sessions: string;
  schedule: string;
  focus: string;
  image: string;
  description: string;
  waMessage: string;
  problems: string[];
  solution: string;
  benefits: string[];
  comparisonNote: string;
}

export const onlineClasses: OnlineClass[] = [
  {
    slug: 'interview-hotel',
    title: 'Pelatihan Bahasa Inggris untuk Interview Hotel',
    price: 'Rp150.000 / jam',
    paymentNote: 'Dibayar per jam, jelas di awal',
    sessions: 'Maks. 6 kali pertemuan',
    schedule: 'Jadwal disesuaikan',
    focus: 'Interview hotel (hospitality)',
    image: '/images/kelas-interview-hotel.jpg',
    description:
      'Latihan bahasa Inggris untuk menghadapi interview di hotel: perkenalan diri, pertanyaan umum HRD, dan situasi kerja di hotel.',
    waMessage:
      'Halo Tim DWBali, saya mau tanya dan daftar Kelas Online: Pelatihan Bahasa Inggris untuk Interview Hotel.',
    problems: [
      'Sudah paham materi interview, tetapi bingung menjawab dalam bahasa Inggris.',
      'Pertanyaan HRD hotel sering memakai istilah kerja yang belum familiar.',
      'Gugup saat harus memperkenalkan diri atau menceritakan pengalaman kerja.',
      'Belum punya teman latihan yang bisa mengoreksi jawaban dan pengucapan.',
    ],
    solution:
      'Tim DWBali memberi latihan bahasa Inggris yang fokus ke interview hotel. Setiap pertemuan kamu berlatih memperkenalkan diri, menjawab pertanyaan umum HRD, dan membahas situasi kerja di hotel. Materi dan tempo latihan mengikuti kemampuanmu, maksimal 6 kali pertemuan. Jadwal disepakati bersama, jadi bisa disesuaikan dengan pekerjaan atau kegiatanmu.',
    benefits: [
      'Lebih siap menjawab pertanyaan umum HRD hotel dalam bahasa Inggris.',
      'Punya jawaban sendiri untuk perkenalan diri dan pengalaman kerja.',
      'Kenal istilah kerja hotel yang sering muncul saat interview.',
      'Lebih percaya diri karena latihan langsung dan mendapat koreksi.',
      'Biaya jelas per jam, mulai Rp150.000, bukan paket jutaan rupiah.',
    ],
    comparisonNote:
      'Di agen atau lembaga lain, paket pelatihan interview sering dijual borongan dengan biaya jutaan rupiah. Di DWBali kamu membayar per jam, jumlah pertemuan dibatasi maksimal 6 kali, dan jadwal bisa disesuaikan.',
  },
  {
    slug: 'interview-kapal-pesiar',
    title: 'Pelatihan Bahasa Inggris untuk Interview Kapal Pesiar',
    price: 'Rp150.000 / jam',
    paymentNote: 'Dibayar per jam, jelas di awal',
    sessions: 'Maks. 6 kali pertemuan',
    schedule: 'Jadwal disesuaikan',
    focus: 'Interview kapal pesiar (cruise)',
    image: '/images/kelas-interview-kapal-pesiar.jpg',
    description:
      'Latihan bahasa Inggris untuk interview kapal pesiar: perkenalan diri, pertanyaan rekruter, dan istilah kerja di kapal pesiar.',
    waMessage:
      'Halo Tim DWBali, saya mau tanya dan daftar Kelas Online: Pelatihan Bahasa Inggris untuk Interview Kapal Pesiar.',
    problems: [
      'Rekruter kapal pesiar memakai bahasa Inggris, sementara kamu belum terbiasa menjawab.',
      'Belum paham istilah kerja di kapal pesiar yang sering dipakai saat interview.',
      'Bingung menceritakan pengalaman kerja dan alasan ingin bekerja di kapal pesiar.',
      'Takut salah jawab atau gugup saat wawancara berlangsung.',
    ],
    solution:
      'Tim DWBali memberi latihan bahasa Inggris yang fokus ke interview kapal pesiar. Kamu berlatih memperkenalkan diri, menjawab pertanyaan rekruter, dan memahami istilah kerja di kapal pesiar. Latihan menyesuaikan kemampuanmu, maksimal 6 kali pertemuan, dengan jadwal yang disepakati bersama.',
    benefits: [
      'Lebih siap menjawab pertanyaan rekruter kapal pesiar dalam bahasa Inggris.',
      'Punya jawaban yang rapi untuk perkenalan diri dan pengalaman kerja.',
      'Paham istilah kerja kapal pesiar yang sering muncul di interview.',
      'Lebih percaya diri karena sudah berlatih dan mendapat koreksi.',
      'Biaya jelas per jam, mulai Rp150.000, tanpa paket jutaan rupiah.',
    ],
    comparisonNote:
      'Agen kapal pesiar sering menjual paket pelatihan atau penempatan dengan biaya jutaan rupiah, dibayar di muka. Di DWBali kamu cukup membayar kelas latihan per jam, maksimal 6 kali pertemuan, dengan jadwal yang disesuaikan.',
  },
  {
    slug: 'simulasi-interview',
    title: 'Kelas Simulasi Interview',
    price: 'Rp150.000',
    paymentNote: 'Dibayar per kelas, jelas di awal',
    sessions: 'Maks. 2 kali pertemuan',
    schedule: 'Jadwal disesuaikan',
    focus: 'Simulasi dan koreksi interview',
    image: '/images/kelas-simulasi-interview.jpg',
    description:
      'Simulasi interview langsung bersama Tim DWBali untuk melatih jawaban, sikap, dan kepercayaan diri sebelum menghadapi rekruter.',
    waMessage:
      'Halo Tim DWBali, saya mau tanya dan daftar Kelas Online: Kelas Simulasi Interview.',
    problems: [
      'Sudah belajar teori interview, tetapi tetap gugup saat ditanya langsung.',
      'Jawaban sering melompat-lompat dan belum tersusun rapi.',
      'Belum tahu bagian mana yang perlu diperbaiki dari cara menjawab dan sikap.',
      'Biaya simulasi interview di agen lain bisa jutaan rupiah.',
    ],
    solution:
      'Tim DWBali mengajak kamu simulasi interview langsung, layaknya wawancara dengan rekruter. Setelah simulasi, kamu mendapat masukan tentang isi jawaban, cara menyampaikan, dan sikap. Maksimal 2 kali pertemuan, jadwal disesuaikan agar tidak mengganggu kerja atau kegiatanmu.',
    benefits: [
      'Merasa lebih siap karena sudah mencoba interview sungguhan.',
      'Dapat koreksi langsung atas jawaban dan cara menjawab.',
      'Tahu kelemahan sendiri sebelum menghadapi rekruter.',
      'Melatih kepercayaan diri dan sikap saat interview.',
      'Biaya Rp150.000 untuk maksimal 2 kali pertemuan, tidak sampai jutaan rupiah.',
    ],
    comparisonNote:
      'Di agen atau lembaga lain, simulasi interview sering masuk paket dengan biaya jutaan rupiah. Di DWBali simulasi bisa diambil terpisah dengan biaya Rp150.000 untuk maksimal 2 kali pertemuan dan jadwal disesuaikan.',
  },
];

export function getOnlineClass(slug: string): OnlineClass | undefined {
  return onlineClasses.find((item) => item.slug === slug);
}
