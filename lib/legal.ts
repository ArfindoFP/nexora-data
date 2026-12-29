export type LegalSection = {
  id: string;
  title: string;
  paragraphs?: string[];
  items?: string[];
};

export type LegalDocument = {
  title: string;
  description: string;
  updatedLabel: string;
  intro: string;
  sections: LegalSection[];
};

export const ketentuanLayanan: LegalDocument = {
  title: "Ketentuan Layanan",
  description:
    "Ketentuan layanan servis HP, laptop, PC, dan printer di Nexora Data: diagnosa, garansi, pembayaran, panggil teknisi, dan booking.",
  updatedLabel: "Desember 2026",
  intro:
    "Ketentuan ini berlaku saat kamu memakai layanan servis, booking, atau halaman cek status di Nexora Data. Kalau ada bagian yang belum jelas, tanyakan ke admin sebelum perangkat diserahkan.",
  sections: [
    {
      id: "layanan",
      title: "Layanan yang kami kerjakan",
      paragraphs: [
        "Nexora Data melayani perbaikan HP, laptop, PC, dan printer di workshop Jl. Raya Pulo Gebang No. 8, Pulo Gebang, Cakung, Jakarta Timur. Perangkat dikerjakan di workshop, bukan dikirim ke pihak ketiga.",
        "Kamu bisa datang langsung, minta teknisi datang, atau minta perangkat dijemput. workshop buka setiap hari mulai 09.30 sampai 21.30.",
        "Kami berhak menolak atau menghentikan pengerjaan kalau ada indikasi kuat perangkat atau data berasal dari pencurian, penipuan, peretasan, kejahatan digital, atau pelanggaran hukum lain.",
      ],
    },
    {
      id: "diagnosa",
      title: "Diagnosa dan persetujuan harga",
      paragraphs: [
        "Pemeriksaan awal tidak dikenakan biaya, termasuk kalau kamu memutuskan tidak melanjutkan perbaikan.",
        "Kami menyebutkan kerusakan, pilihan part original atau OEM, risiko pengerjaan, perkiraan waktu selesai, dan rincian biaya sebelum mulai mengerjakan. Pengerjaan baru dimulai setelah kamu setuju.",
        "Kalau di tengah pengerjaan ditemukan kerusakan lain, kami menghubungimu dulu untuk menyepakati biaya tambahan.",
        "Supaya diagnosa akurat, sampaikan riwayat perangkat: pernah jatuh, terkena air, dibongkar, atau dipulihkan datanya sebelumnya.",
        "Kamu bisa menolak tindakan tertentu atau membatalkan pengerjaan sebelum tahap lanjutan. Biaya untuk pekerjaan yang sudah dikerjakan mengikuti kesepakatan sebelumnya.",
      ],
    },
    {
      id: "kewajiban",
      title: "Kewajibanmu",
      items: [
        "Kamu menyatakan perangkat yang diserahkan milikmu sendiri atau kamu punya izin dari pemiliknya. Kami bisa meminta bukti kepemilikan.",
        "Kami berharap kamu aktif merespons WhatsApp selama pengerjaan supaya persetujuan biaya tambahan dan pengambilan perangkat tidak tertunda.",
        "Kalau kamu meminta pemulihan data, siapkan media penyimpanan untuk hasilnya, misalnya HDD eksternal, SSD, atau flashdisk.",
      ],
    },
    {
      id: "panggil-jemput",
      title: "Panggil teknisi dan jemput-antar",
      paragraphs: [
        "Layanan panggil teknisi dan jemput-antar butuh alamat lengkap. Area layanan, biaya kunjungan atau antar, dan jadwal dikonfirmasi admin lewat WhatsApp sebelum disepakati.",
        "Perangkat dari luar kota bisa dikirim lewat ekspedisi. Hubungi WhatsApp admin dulu untuk konfirmasi alamat dan ekspedisi yang dipakai. Biaya pengiriman pulang-pergi ditanggung pemilik perangkat.",
      ],
    },
    {
      id: "garansi",
      title: "Garansi",
      paragraphs: [
        "Garansi menutup jasa pemasangan dan part yang kami sediakan. Masa garansi tercatat di nota dan bisa dicek di halaman cek status memakai nomor tiket dan nomor WhatsApp terdaftar.",
        "Kalau masalah yang sama muncul lagi selama masa garansi, kami periksa dan perbaiki ulang tanpa biaya tambahan.",
        "Kerusakan baru akibat jatuh atau cairan tidak termasuk cakupan garansi.",
      ],
    },
    {
      id: "data-perangkat",
      title: "Data di perangkatmu",
      paragraphs: [
        "Sebelum membongkar, kami menanyakan apakah ada data yang harus diselamatkan.",
        "Untuk drive yang rusak, pemulihan data dikerjakan terpisah dan hasilnya tidak selalu bisa 100 persen, tergantung kondisi media.",
        "Kami menjaga kerahasiaan data di perangkatmu. Teknisi hanya mengakses data yang diperlukan untuk diagnosa, perbaikan, atau pemulihan data yang kamu minta.",
        "Teknisi dan staf terikat perjanjian kerahasiaan. Data di dalam perangkat tidak disalin ke perangkat pribadi, tidak dibagikan, dan tidak dipakai di luar keperluan servis.",
        "Hasil pemulihan data diserahkan ke pemilik perangkat, disertai informasi file yang berhasil dipulihkan dan penjelasan untuk data yang gagal diselamatkan. Salinan kerja sementara dihapus paling lama 7 hari setelah data diserahkan ke pemilik atau setelah pemulihan dinyatakan gagal.",
      ],
    },
    {
      id: "pembayaran",
      title: "Pembayaran",
      paragraphs: [
        "Pembayaran dilakukan setelah perangkat dites dan kamu memastikan kondisinya sesuai kesepakatan.",
        "Metode pembayaran yang diterima: tunai, transfer bank, dan QRIS.",
      ],
    },
    {
      id: "booking",
      title: "Booking dan pembatalan",
      paragraphs: [
        "Booking lewat situs belum mengunci jadwal. Admin mengonfirmasi jadwal dan metode layanan lewat WhatsApp.",
        "Kalau mau membatalkan atau mengubah jadwal, kabari admin lewat WhatsApp sebelum waktu yang disepakati.",
      ],
    },
    {
      id: "tanggung-jawab",
      title: "Batas tanggung jawab kami",
      paragraphs: [
        "Kamu bertanggung jawab menyimpan cadangan data penting sebelum menyerahkan perangkat.",
        "Kalau perangkat rusak akibat kelalaian teknisi kami selama pengerjaan, kami perbaiki ulang tanpa biaya tambahan. Tanggung jawab kami terbatas pada perbaikan ulang perangkat tersebut, kecuali ditentukan lain oleh hukum.",
        "Kerusakan baru akibat jatuh atau cairan setelah perangkat diserahkan kembali bukan tanggung jawab kami.",
        "Perangkat yang sudah selesai dan sudah kami kabari lewat WhatsApp disimpan di workshop. Kalau lebih dari 1 tahun belum diambil, perangkat tidak lagi menjadi tanggung jawab kami.",
        "Ketentuan ini mengikuti hukum Indonesia. Kalau ada sengketa, kita selesaikan dulu lewat musyawarah. Kalau musyawarah tidak selesai, sengketa diselesaikan di Pengadilan Negeri Jakarta Timur.",
      ],
    },
    {
      id: "perubahan",
      title: "Perubahan ketentuan",
      paragraphs: [
        "Ketentuan ini bisa diperbarui kalau ada perubahan layanan. Tanggal pembaruan terakhir tercantum di atas halaman.",
        "Pertanyaan tentang ketentuan ini bisa dikirim ke WhatsApp 0815 1616 343 atau email Nexora.dat4@gmail.com.",
      ],
    },
  ],
};

export const kebijakanPrivasi: LegalDocument = {
  title: "Kebijakan Privasi",
  description:
    "Data apa yang dikumpulkan Nexora Data saat kamu booking, cek status servis, cek garansi, atau mengirim testimoni, dan bagaimana data itu dipakai.",
  updatedLabel: "Desember 2026",
  intro:
    "Halaman ini menjelaskan data apa yang kami simpan, untuk apa, dan bagaimana kamu bisa minta datamu dihapus. Kami memproses data pribadi dengan mengacu pada Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.",
  sections: [
    {
      id: "data",
      title: "Data yang kami kumpulkan",
      paragraphs: ["Kami hanya meminta data yang diperlukan untuk menangani servis."],
      items: [
        "Form booking: nama, nomor WhatsApp, jenis perangkat, merek, tipe, keluhan, metode layanan, usulan jadwal, dan alamat kalau kamu memilih panggil teknisi atau jemput-antar.",
        "Form testimoni: nama, rating, pesan, nomor tiket (opsional), dan nomor WhatsApp (opsional).",
        "Data pelanggan dan order yang dicatat admin saat perangkat diterima: nama, kontak, perangkat, keluhan, riwayat servis, nota, dan data garansi.",
        "Nomor tiket dan nomor WhatsApp yang kamu masukkan di halaman cek status dan cek garansi.",
        "Alamat IP untuk membatasi jumlah permintaan ke endpoint publik dan login admin.",
      ],
    },
    {
      id: "tujuan",
      title: "Untuk apa data dipakai",
      items: [
        "Menghubungi kamu lewat WhatsApp untuk konfirmasi booking, estimasi biaya, dan kabar pengerjaan.",
        "Mencatat order, membuat nota, dan menyimpan data garansi.",
        "Menampilkan progres servis di channel Telegram publik.",
        "Mencocokkan nomor tiket saat kamu cek status servis atau cek garansi.",
        "Menampilkan testimoni yang sudah disetujui admin.",
        "Membatasi percobaan berulang di endpoint publik dan login admin.",
        "Mengukur kunjungan halaman publik lewat Google Analytics 4.",
      ],
    },
    {
      id: "akses",
      title: "Siapa yang bisa melihat data",
      paragraphs: [
        "Di dashboard admin, akses staf dibatasi sesuai peran. Teknisi hanya melihat order yang ditugaskan kepadanya.",
        "Untuk menampilkan progres servis, staf bisa memposting info unit ke channel Telegram publik. Postingan memuat nama pelanggan, nomor HP yang disamarkan, jenis dan merek perangkat, keluhan, tindakan, dan foto perangkat. Isi data dari dalam perangkat pelanggan tidak ikut diposting.",
        "Di testimoni publik, nama ditampilkan disingkat dan nomor WhatsApp tidak pernah dipublikasikan. Hanya testimoni yang disetujui admin yang tampil.",
      ],
    },
    {
      id: "pihak-ketiga",
      title: "Pihak ketiga yang kami pakai",
      items: [
        "Supabase untuk database dan penyimpanan file.",
        "WhatsApp untuk komunikasi soal booking, pengerjaan, dan klaim garansi.",
        "Telegram untuk channel publik progres servis unit.",
        "Google Maps untuk menampilkan peta lokasi workshop.",
        "Google Analytics 4 untuk statistik kunjungan halaman publik. Script Analytics tidak dimuat di halaman admin dan gerbang sambutan.",
      ],
      paragraphs: [
        "Saat ini Google Analytics 4 dimuat di halaman publik tanpa banner persetujuan terpisah. Kalau ingin menolak pelacakan, kamu bisa memakai pengaturan browser atau pemblokir.",
      ],
    },
    {
      id: "retensi",
      title: "Berapa lama data disimpan",
      paragraphs: [
        "Kami menyimpan data hanya selama diperlukan untuk layanan, garansi, dan kewajiban hukum. Setelah jangka waktu berikut, data dihapus atau dianonimkan.",
      ],
      items: [
        "Booking yang dibatalkan atau tidak dikonversi menjadi order: dihapus paling lama 30 hari setelah tanggal booking.",
        "Data pelanggan, perangkat, order, garansi, dan foto order: disimpan selama masa garansi ditambah 1 tahun.",
        "Invoice, pembayaran, dan nota: disimpan 10 tahun sesuai ketentuan perpajakan.",
        "Testimoni yang tayang: disimpan selama tampil di situs atau sampai kamu minta dihapus. Testimoni yang ditolak: dihapus paling lama 30 hari setelah moderasi.",
        "Salinan kerja pemulihan data: dihapus paling lama 7 hari setelah data diserahkan atau pemulihan dinyatakan gagal.",
        "Alamat IP untuk rate limit: dibersihkan otomatis setelah masa berlakunya habis.",
        "Data kunjungan di Google Analytics 4 disimpan sesuai setelan retensi di properti Google Analytics kami.",
      ],
    },
    {
      id: "keamanan",
      title: "Keamanan data",
      paragraphs: [
        "Akses ke dashboard admin memakai akun staf dengan sesi login dan izin per modul. Teknisi hanya bisa membuka order yang ditugaskan kepadanya.",
        "Data pelanggan, order, dan garansi disimpan di Supabase.",
      ],
    },
    {
      id: "data-perangkat",
      title: "Data di perangkat dan pemulihan data",
      paragraphs: [
        "Perangkat yang kamu serahkan berisi data pribadi. Bagian ini menjelaskan cara kami menjaganya selama perangkat ada di workshop.",
        "Perangkat dikerjakan teknisi di workshop, bukan dikirim ke pihak ketiga. Teknisi hanya mengakses data yang diperlukan untuk diagnosa, perbaikan, atau pemulihan data.",
        "Teknisi dan staf terikat perjanjian kerahasiaan.",
        "Kami tidak menyalin isi data dari perangkat pelanggan ke perangkat pribadi atau penyimpanan di luar keperluan servis. Kami juga tidak membagikan atau memakai isi data itu di luar keperluan servis.",
        "Hasil pemulihan data diserahkan ke pemilik perangkat. Salinan kerja sementara disimpan di drive eksternal milik NEXORA yang disimpan di workshop, bukan di perangkat pribadi teknisi. Salinan dihapus paling lama 7 hari setelah data diserahkan ke pemilik atau setelah pemulihan dinyatakan gagal.",
        "Kalau pemulihan data tidak berhasil, kami menginformasikan hasilnya ke kamu.",
        "Pertanyaan atau permintaan soal data di perangkat bisa dikirim ke kontak di bagian Hubungi kami.",
      ],
    },
    {
      id: "hak",
      title: "Hak kamu atas data",
      paragraphs: ["Kamu bisa menghubungi kami untuk:"],
      items: [
        "Minta salinan data yang kami simpan.",
        "Minta perbaikan data yang salah.",
        "Minta data dihapus kalau sudah tidak diperlukan untuk layanan.",
        "Tanya bagaimana data kamu dipakai.",
      ],
    },
    {
      id: "kontak",
      title: "Hubungi kami",
      paragraphs: [
        "Nexora Data adalah pengendali data pribadi untuk layanan ini. Alamat kami di Jl. Raya Pulo Gebang No. 8, RT.5/RW.6, Pulo Gebang, Kec. Cakung, Jakarta Timur 13950.",
        "Kirim permintaan soal data atau pertanyaan tentang kebijakan ini ke WhatsApp 0815 1616 343 atau email Nexora.dat4@gmail.com.",
      ],
    },
    {
      id: "perubahan",
      title: "Perubahan kebijakan",
      paragraphs: [
        "Kebijakan ini bisa diperbarui kalau data yang kami kumpulkan atau cara pemakaiannya berubah. Tanggal pembaruan terakhir tercantum di atas halaman.",
      ],
    },
  ],
};
