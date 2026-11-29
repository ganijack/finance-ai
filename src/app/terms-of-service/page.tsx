import Link from "next/link";
import { LandingNavbar } from "@/components/landing/navbar";
import { LandingFooter } from "@/components/landing/footer";

export default function TermsOfServicePage() {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      <LandingNavbar />

      <main className="flex-1 pt-28 pb-16 sm:pt-32 sm:pb-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-10 shadow-xs space-y-6">
            <div className="border-b border-border pb-5">
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
                Syarat &amp; Ketentuan (Terms of Service)
              </h1>
              <p className="text-sm text-muted-foreground mt-2">
                Terakhir diperbarui: 29 November 2026
              </p>
            </div>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">
                1. Penerimaan Ketentuan
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Dengan mendaftar, mengakses, atau menggunakan FinanceAI (&quot;Layanan&quot;), Anda menyetujui untuk terikat oleh Syarat &amp; Ketentuan ini serta{" "}
                <Link
                  href="/privacy-policy"
                  className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Kebijakan Privasi
                </Link>{" "}
                kami. Jika Anda tidak menyetujui ketentuan ini, harap tidak menggunakan Layanan.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">
                2. Ruang Lingkup Layanan
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                FinanceAI menyediakan platform pembukuan digital dan otomasi pesanan UMKM yang mencakup:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                <li>
                  <strong className="text-foreground">Pencatatan Multimodal AI:</strong> Ekstraksi transaksi dari pesan teks santai, pesan suara (Voice Note/VN), dan foto atau PDF struk belanja, dilengkapi alur konfirmasi dan edit (Human-in-the-Loop) sebelum disimpan.
                </li>
                <li>
                  <strong className="text-foreground">Deteksi Kenaikan HPP (COGS Alert):</strong> Pemantauan histori harga satuan bahan baku serta notifikasi peringatan saat kenaikan harga melewati ambang batas yang Anda atur.
                </li>
                <li>
                  <strong className="text-foreground">WA Commerce &amp; Rekonsiliasi MDR:</strong> Katalog produk multi-merchant via WhatsApp, tautan toko khusus, pembuatan tautan pembayaran melalui Midtrans, serta perhitungan otomatis Gross Sales, potongan biaya MDR, dan Net Bank Payout.
                </li>
                <li>
                  <strong className="text-foreground">Laporan &amp; Penasihat Mingguan:</strong> Laporan Laba Rugi, Arus Kas dengan pemisahan entitas usaha dan pribadi, serta ringkasan mingguan yang dikirim melalui WhatsApp.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">
                3. Akun &amp; Tanggung Jawab Pengguna
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                <li>
                  Anda wajib memberikan informasi yang akurat saat pendaftaran (nama lengkap, username, alamat email, serta data usaha/nomor WhatsApp jika mengaktifkan WA Commerce).
                </li>
                <li>
                  Anda bertanggung jawab menjaga kerahasiaan kata sandi dan setiap aktivitas yang terjadi pada akun Anda.
                </li>
                <li>
                  Anda bertanggung jawab memeriksa kembali setiap hasil ekstraksi AI (nominal, kategori, jenis transaksi usaha/pribadi) pada tahap konfirmasi sebelum menyetujuinya masuk ke pembukuan.
                </li>
                <li>
                  Anda dilarang menggunakan Layanan untuk aktivitas melanggar hukum, penipuan transaksi, atau pengiriman spam melalui integrasi WhatsApp.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">
                4. Layanan Pihak Ketiga
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Sebagian fitur FinanceAI bergantung pada layanan pihak ketiga seperti Meta (WhatsApp Business API), Midtrans (gerbang pembayaran), Supabase (autentikasi &amp; basis data), dan Google Gemini AI (ekstraksi teks, suara, dan gambar). Ketersediaan fitur terkait tunduk pada ketentuan dan status operasional masing-masing penyedia layanan tersebut.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">
                5. Batasan Tanggung Jawab
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Seluruh laporan keuangan, peringatan kenaikan HPP, dan saran penasihat mingguan di FinanceAI disediakan sebagai alat bantu pengelolaan usaha, bukan merupakan nasihat hukum, audit akuntansi bersertifikat, atau konsultasi perpajakan resmi. Keputusan bisnis, penetapan harga jual, dan pelaporan pajak tetap menjadi tanggung jawab penuh pengguna.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">
                6. Perubahan Ketentuan &amp; Penghentian Layanan
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Kami dapat memperbarui Syarat &amp; Ketentuan ini sewaktu-waktu seiring perkembangan fitur. Perubahan akan ditampilkan pada halaman ini beserta tanggal pembaruan terbaru. Kami juga berhak menangguhkan akun yang terbukti menyalahgunakan Layanan atau melanggar ketentuan ini.
              </p>
            </section>

            <section className="space-y-2 pt-2 border-t border-border">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">
                7. Kontak
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Jika Anda memiliki pertanyaan terkait Syarat &amp; Ketentuan ini, silakan hubungi kami melalui email:{" "}
                <a
                  href="mailto:admin@financeai.com"
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  admin@financeai.com
                </a>
              </p>
            </section>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
