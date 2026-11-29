# Checklist Pengujian Black-Box & Instrumen UAT / SUS (RQ3 PKM-KC)

Dokumen ini disusun sebagai instrumen evaluasi fungsional (**Black-Box Testing**) dan evaluasi kegunaan (**User Acceptance Testing / System Usability Scale**) untuk menjawab **RQ3** pada penelitian PKM-KC **FinanceAI** bersama responden pelaku UMKM.

---

## 1. Informasi Sesi Pengujian

| Field | Isian |
| --- | --- |
| Kode Responden | `UMKM-___` |
| Nama Pemilik / Pengelola Usaha | |
| Nama & Bidang Usaha | (Kuliner / Retail / Jasa / Lainnya) |
| Perangkat Uji | (Android / iOS / Desktop, Browser) |
| Tanggal & Waktu Pengujian | |
| Nama Penguji / Fasilitator | |

---

## 2. Bagian A: Skenario Pengujian Fungsional (Black-Box Testing)

**Petunjuk Pengisian:** Beri tanda `PASS` apabila hasil aktual sesuai dengan ekspektasi, atau `FAIL` disertai catatan bug pada kolom Catatan.

### 2.1 Autentikasi, Profil Usaha & Konfigurasi MDR/COGS (`/settings`)

| ID | Modul / Fitur | Skenario Uji (Input & Aksi) | Hasil yang Diharapkan (Expected Result) | Status (PASS/FAIL) | Catatan |
| --- | --- | --- | --- | --- | --- |
| BB-01 | Login & Akses Dashboard | Login menggunakan akun UMKM terdaftar melalui `/login`. | User berhasil diarahkan ke `/dashboard` dan menu navigasi tampil lengkap. | | |
| BB-02 | Simpan Profil Usaha & WA | Buka `/settings`, isi Nama Usaha (mis. "Kopi Nusantara") dan Nomor WhatsApp `0812-3456-7890`, lalu klik **Simpan Pengaturan Bisnis**. | Data tersimpan, nomor WA otomatis ternormalisasi menjadi `6281234567890`, dan tetap tersimpan setelah reload halaman. | | |
| BB-03 | Validasi Nomor WA Tidak Valid | Masukkan nomor WA tidak valid (mis. `12345`) di `/settings` lalu simpan. | Sistem menolak dengan pesan error validasi yang jelas dan tidak menimpa data lama. | | |
| BB-04 | Konfigurasi Tarif MDR & Ambang COGS | Ubah MDR QRIS (`0.7%`), MDR E-Wallet (`2%`), Biaya Flat VA (`Rp 4.000`), Ambang COGS (`5%`), serta toggle **Ringkasan Mingguan WhatsApp**, lalu simpan. | Seluruh nilai tersimpan akurat (rasio desimal di database sesuai persentase UI) dan muncul notifikasi sukses. | | |

### 2.2 Pencatatan Multimodal WhatsApp & Human-in-the-Loop (HITL)

| ID | Modul / Fitur | Skenario Uji (Input & Aksi) | Hasil yang Diharapkan (Expected Result) | Status (PASS/FAIL) | Catatan |
| --- | --- | --- | --- | --- | --- |
| BB-05 | Input Struk Belanja (OCR) | Kirim foto struk belanja bahan baku ke bot WhatsApp FinanceAI. | Bot mengekstrak item, kuantitas, harga satuan, total, dan mengirim draf konfirmasi HITL (tombol Setujui / Edit / Batal). | | |
| BB-06 | Input Voice Note | Kirim pesan suara kasual (mis. "Beli gula aren 2 kg harga 60 ribu untuk kedai"). | Transkrip diproses menjadi draf transaksi kategori `COGS`, entitas `BUSINESS`, dan menunggu konfirmasi merchant. | | |
| BB-07 | Input Chat Teks & Pemisahan Entitas | Kirim pesan teks pengeluaran pribadi (mis. "Beli makan malam pribadi 35rb"). | Bot mengklasifikasikan transaksi ke entitas `PERSONAL` agar tidak tercampur dengan kas usaha. | | |
| BB-08 | Alur Edit & Approve HITL | Merchant memilih tombol Edit pada draf, mengubah nominal/item, lalu klik Setujui. | Transaksi masuk ke buku besar (`Expense`) dengan angka hasil koreksi merchant; transaksi duplikat dicegah oleh idempotensi webhook. | | |

### 2.3 Peringatan Kenaikan Harga Bahan Baku (COGS Alerts)

| ID | Modul / Fitur | Skenario Uji (Input & Aksi) | Hasil yang Diharapkan (Expected Result) | Status (PASS/FAIL) | Catatan |
| --- | --- | --- | --- | --- | --- |
| BB-09 | Deteksi Kenaikan Harga Bahan | Catat pembelian bahan baku yang sama dengan harga satuan naik >= ambang batas (mis. naik 10% dari pembelian sebelumnya). | Sistem mencatat riwayat di `RawMaterialPrice` dan membuat `Notification` bertipe `WARNING`. | | |
| BB-10 | Widget COGS Alerts di Dashboard | Buka `/dashboard` setelah terjadi kenaikan harga bahan baku. | Widget **Peringatan Harga Bahan Baku (COGS)** menampilkan notifikasi terbaru lengkap dengan tombol cepat ke `/reports` dan `/settings`. | | |

### 2.4 WA Commerce & Rekonsiliasi MDR Payment Gateway (`/wa-commerce`)

| ID | Modul / Fitur | Skenario Uji (Input & Aksi) | Hasil yang Diharapkan (Expected Result) | Status (PASS/FAIL) | Catatan |
| --- | --- | --- | --- | --- | --- |
| BB-11 | Kelola Produk Katalog WA | Tambah, edit, aktifkan/nonaktifkan produk di tab **Produk** pada `/wa-commerce`. | Perubahan langsung tersimpan dan tercermin pada daftar katalog produk. | | |
| BB-12 | Rekonsiliasi Gross vs MDR vs Net | Pelanggan membayar order WA via Midtrans (QRIS/E-Wallet/VA) hingga status `PAID`. Buka `/wa-commerce`. | Kartu statistik menampilkan **Gross Sales**, **Total Potongan MDR**, dan **Net Bank Payout** secara akurat (`Net = Gross - MDR`). | | |
| BB-13 | Detail MDR per Pesanan Lunas | Periksa baris pesanan berstatus `PAID` pada tabel desktop dan kartu mobile di `/wa-commerce`. | Kolom/kartu menampilkan metode pembayaran (`paymentType`), potongan MDR (`mdrFee`), dan dana bersih (`netAmount`). | | |

### 2.5 Deterministic Ledger Engine & Laporan Keuangan UMKM Bankable (`/reports`)

| ID | Modul / Fitur | Skenario Uji (Input & Aksi) | Hasil yang Diharapkan (Expected Result) | Status (PASS/FAIL) | Catatan |
| --- | --- | --- | --- | --- | --- |
| BB-14 | Akurasi Kalkulasi Laba Rugi | Bandingkan angka pada tab **Laporan Laba Rugi** (`/reports`) dengan penjumlahan manual transaksi di periode sama. | Selisih = `Rp 0`. Rumus terpenuhi: `Net Sales = Gross Sales - MDR`, `Gross Profit = Net Sales - COGS`, `Net Profit = Total Income - MDR - COGS - Operasional`. | | |
| BB-15 | Pemisahan Entitas Bisnis vs Pribadi | Ganti toggle entitas antara **Usaha / Bisnis**, **Pribadi**, dan **Semua**. | Angka Laba Rugi dan Arus Kas berubah sesuai filter entitas; pengeluaran pribadi tidak mengurangi laba usaha pada mode **Usaha / Bisnis**. | | |
| BB-16 | Filter Periode Laporan | Uji preset **Minggu Ini**, **Bulan Ini**, **Kuartal Ini**, serta rentang tanggal **Custom** (termasuk uji validasi tanggal mulai > tanggal akhir). | Laporan termuat sesuai rentang tanggal; jika rentang tidak valid muncul pesan error yang jelas. | | |
| BB-17 | Laporan Arus Kas Harian | Buka tab **Laporan Arus Kas (Cash Flow)** pada `/reports`. | Menampilkan total Kas Masuk, Kas Keluar (MDR, COGS, Operasional), Arus Kas Bersih, dan tabel/kartu mutasi harian beserta saldo berjalan. | | |
| BB-18 | Export CSV & Cetak PDF Bankable | Klik tombol **Export CSV**, lalu klik tombol **Cetak / PDF**. | File `.csv` terunduh rapi dan dapat dibuka di Excel; pratinjau cetak menampilkan kop resmi UMKM tanpa sidebar/topbar, siap disimpan ke PDF untuk KUR/bank. | | |

### 2.6 Weekly Conversational Financial Advisor (`/api/cron/weekly-advisor`)

| ID | Modul / Fitur | Skenario Uji (Input & Aksi) | Hasil yang Diharapkan (Expected Result) | Status (PASS/FAIL) | Catatan |
| --- | --- | --- | --- | --- | --- |
| BB-19 | Kirim Ringkasan Mingguan ke WA | Klik tombol **Kirim Ringkasan Mingguan ke WA** di halaman `/reports`. | Sistem menghitung angka deterministik 7 hari terakhir vs 7 hari sebelumnya, menampilkan pratinjau narasi AI, dan mengirim pesan ke nomor WA merchant. | | |
| BB-20 | Integritas Angka Tanpa Halusinasi | Cocokkan seluruh angka rupiah dan persentase di teks WhatsApp Weekly Advisor terhadap angka pada `/reports` (periode 7 hari). | Seluruh angka identik 100% dengan hasil kalkulasi deterministik (zero arithmetic hallucination). | | |
| BB-21 | Eksekusi Cron Terproteksi | Panggil `POST /api/cron/weekly-advisor` dengan header `Authorization: Bearer <CRON_SECRET>` dan tanpa token. | Tanpa token/session ditolak `401 Unauthorized`; dengan `CRON_SECRET` valid mengirim ringkasan hanya ke merchant dengan `weeklyReportEnabled = true`. | | |

### 2.7 Responsivitas UI & Tema (Mobile 320px - Desktop, Light/Dark Mode)

| ID | Modul / Fitur | Skenario Uji (Input & Aksi) | Hasil yang Diharapkan (Expected Result) | Status (PASS/FAIL) | Catatan |
| --- | --- | --- | --- | --- | --- |
| BB-22 | Layout Mobile 320px - 390px | Buka `/dashboard`, `/reports`, `/wa-commerce`, dan `/settings` pada lebar layar `320px` dan `375px`. | Tidak ada horizontal overflow, teks dan angka uang tidak terpotong, kartu dan tombol mudah disentuh (minimal `36px`). | | |
| BB-23 | Light Mode & Dark Mode | Alihkan tema antara Terang dan Gelap pada halaman `/reports`, `/wa-commerce`, `/settings`, dan `/dashboard`. | Seluruh teks, kartu, tabel, badge status, dan input tetap memiliki kontras tinggi dan terbaca jelas di kedua mode. | | |

---

## 3. Bagian B: Kuesioner System Usability Scale (SUS) Bahasa Indonesia

**Petunjuk untuk Responden UMKM:**
Berikan penilaian Anda terhadap pengalaman menggunakan aplikasi **FinanceAI** dengan melingkari atau mencentang angka **1 sampai 5** pada setiap pernyataan:
- **1** = Sangat Tidak Setuju (STS)
- **2** = Tidak Setuju (TS)
- **3** = Netral / Ragu-ragu (N)
- **4** = Setuju (S)
- **5** = Sangat Setuju (SS)

| No | Pernyataan | 1 (STS) | 2 (TS) | 3 (N) | 4 (S) | 5 (SS) |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| 1 | Saya merasa ingin menggunakan FinanceAI secara rutin untuk membantu pencatatan keuangan usaha saya. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 2 | Saya merasa FinanceAI terlalu rumit dan tidak perlu serumit ini. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 3 | Saya merasa FinanceAI mudah digunakan. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 4 | Saya merasa membutuhkan bantuan orang teknis agar dapat menggunakan FinanceAI. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 5 | Saya merasa berbagai fitur di FinanceAI (pencatatan WA, rekonsiliasi MDR, laporan Laba Rugi/Arus Kas) terintegrasi dengan baik. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 6 | Saya merasa terlalu banyak hal yang tidak konsisten pada FinanceAI. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 7 | Saya yakin sebagian besar pelaku UMKM dapat mempelajari cara menggunakan FinanceAI dengan cepat. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 8 | Saya merasa FinanceAI sangat merepotkan atau membingungkan saat digunakan. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 9 | Saya merasa sangat percaya diri saat menggunakan FinanceAI untuk memantau keuangan usaha saya. | [ ] | [ ] | [ ] | [ ] | [ ] |
| 10 | Saya perlu mempelajari banyak hal terlebih dahulu sebelum bisa mulai menggunakan FinanceAI. | [ ] | [ ] | [ ] | [ ] | [ ] |

---

## 4. Panduan Perhitungan & Interpretasi Skor SUS

### Rumus Perhitungan per Responden
1. Untuk **pernyataan nomor ganjil** (`1, 3, 5, 7, 9`):
   $$\text{Kontribusi Ganjil} = \text{Skor Responden} - 1$$
2. Untuk **pernyataan nomor genap** (`2, 4, 6, 8, 10`):
   $$\text{Kontribusi Genap} = 5 - \text{Skor Responden}$$
3. Jumlahkan seluruh kontribusi 10 item, lalu kalikan **2,5**:
   $$\text{Skor SUS} = \left(\sum_{i=1}^{10} \text{Kontribusi}_i\right) \times 2.5$$

### Tabel Interpretasi Skor SUS (Bangor et al.)

| Rentang Skor SUS | Grade | Kategori Kelayakan (Adjective Rating) | Penerimaan (Acceptability) |
| --- | :---: | --- | --- |
| `85 - 100` | A | Best Imaginable / Excellent | Acceptable |
| `71 - 84.9` | B | Good | Acceptable |
| `51 - 70.9` | C / D | OK / Marginal | Marginal |
| `0 - 50.9` | F | Poor / Awful | Not Acceptable |

Target kelayakan PKM-KC (RQ3): rata-rata skor SUS responden UMKM minimal **>= 70** (kategori *Good / Acceptable*) dan tingkat kelulusan Black-Box Testing **100%** pada fitur inti.

---

## 5. Catatan Kualitatif & Rekapitulasi Evaluasi RQ3

### Pertanyaan Terbuka Responden UMKM
1. **Fitur apa yang paling membantu operasional usaha Anda sehari-hari?**
   - Jawaban: _______________________________________________________
2. **Bagian mana yang masih membingungkan atau perlu disederhanakan?**
   - Jawaban: _______________________________________________________
3. **Apakah format cetak PDF Laporan Laba Rugi & Arus Kas sudah mudah dipahami untuk kebutuhan pencatatan usaha atau pengajuan KUR/bank?**
   - Jawaban: _______________________________________________________

### Tabel Rekapitulasi Responden (Diisi Tim Peneliti)

| Kode Responden | Bidang Usaha | Black-Box Pass Rate (%) | Skor SUS | Kategori SUS | Catatan Utama |
| --- | --- | :---: | :---: | :---: | --- |
| `UMKM-01` | | | | | |
| `UMKM-02` | | | | | |
| `UMKM-03` | | | | | |
| `UMKM-04` | | | | | |
| `UMKM-05` | | | | | |
| **Rata-rata** | | | | | |
