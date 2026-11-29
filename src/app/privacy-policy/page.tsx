import { LandingNavbar } from "@/components/landing/navbar";
import { LandingFooter } from "@/components/landing/footer";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      <LandingNavbar />

      <main className="flex-1 pt-28 pb-16 sm:pt-32 sm:pb-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-10 shadow-xs space-y-6">
            <div className="border-b border-border pb-5">
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
                Kebijakan Privasi (Privacy Policy)
              </h1>
              <p className="text-sm text-muted-foreground mt-2">
                Terakhir diperbarui: 14 Agustus 2026
              </p>
            </div>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">1. Pendahuluan</h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                FinanceAI (&quot;kami&quot;) mengoperasikan platform pencatatan keuangan dengan fitur integrasi pesanan WhatsApp. Kebijakan Privasi ini menjelaskan bagaimana kami mengumpulkan, menggunakan, dan melindungi informasi pribadi Anda.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">2. Informasi yang Kami Kumpulkan</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                <li><strong className="text-foreground">Informasi Akun:</strong> Nama, alamat email, dan preferensi mata uang saat Anda mendaftar.</li>
                <li><strong className="text-foreground">Data Keuangan:</strong> Catatan pemasukan, pengeluaran, foto struk, dan transaksi yang Anda masukkan ke dalam platform.</li>
                <li><strong className="text-foreground">Data WhatsApp:</strong> Nomor telepon dan isi pesan saat pelanggan berinteraksi dengan bot WhatsApp untuk memesan produk.</li>
                <li><strong className="text-foreground">Data Pembayaran:</strong> Detail status transaksi yang diproses melalui mitra pembayaran kami (Midtrans). Kami tidak menyimpan nomor kartu kredit atau kredensial perbankan Anda.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">3. Penggunaan Informasi</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                <li>Menyediakan dan memelihara layanan pencatatan keuangan serta laporan arus kas.</li>
                <li>Memproses pesanan pelanggan dan tautan pembayaran melalui fitur WA Commerce.</li>
                <li>Mengirimkan konfirmasi pesanan dan status pembayaran melalui WhatsApp.</li>
                <li>Meningkatkan keandalan layanan dan pengalaman pengguna.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">4. Pembagian Data Pihak Ketiga</h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Kami tidak menjual data pribadi Anda kepada pihak mana pun. Informasi hanya diteruskan secara terbatas kepada:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                <li><strong className="text-foreground">Meta (WhatsApp):</strong> Untuk pengiriman pesan melalui WhatsApp Business API.</li>
                <li><strong className="text-foreground">Midtrans:</strong> Untuk pemrosesan pembayaran pesanan secara aman.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">5. Keamanan Data &amp; Hak Pengguna</h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Kami menerapkan enkripsi saat pengiriman data (HTTPS/TLS) dan kontrol akses berbasis akun. Anda berhak mengakses, memperbarui, mengekspor, atau menghapus data transaksi Anda kapan saja melalui dashboard maupun dengan menghubungi kami.
              </p>
            </section>

            <section className="space-y-2 pt-2 border-t border-border">
              <h2 className="text-lg sm:text-xl font-semibold text-foreground">6. Kontak</h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Jika Anda memiliki pertanyaan mengenai Kebijakan Privasi ini, hubungi kami melalui email:{" "}
                <a href="mailto:admin@financeai.com" className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">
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
