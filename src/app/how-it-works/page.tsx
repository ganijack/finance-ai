import Link from "next/link";
import { LandingFooter } from "@/components/landing/footer";
import { LandingNavbar } from "@/components/landing/navbar";

const guides = [
  {
    id: "merchant",
    role: "Merchant",
    title: "Kelola toko & pembukuan",
    steps: [
      {
        title: "Siapkan toko di WA Commerce",
        body: "Buka Edit Usaha dan simpan nomor WhatsApp bisnis Anda. Tambahkan produk beserta harganya, lalu bagikan tautan atau QR toko ke pelanggan.",
      },
      {
        title: "Catat belanja lewat chat",
        body: "Kirim foto struk, pesan suara, atau teks seperti “Beli susu untuk kedai 60 ribu”. Periksa draf, pilih Edit Data jika perlu, lalu tekan Konfirmasi & Simpan.",
      },
      {
        title: "Cek hasil penjualan",
        body: "Buka tab Pesanan untuk melihat nilai penjualan, biaya pembayaran (MDR), dan hasil bersih tiap pesanan lunas. Di Laporan, pilih Usaha atau Pribadi untuk melihat laba rugi dan arus kas masing-masing.",
      },
    ],
  },
  {
    id: "customer",
    role: "Customer",
    title: "Pesan lewat WhatsApp",
    steps: [
      {
        title: "Buka toko",
        body: "Pindai QR atau buka tautan dari penjual, lalu kirim pesan toko yang sudah terisi. Masukkan nama dan nomor meja jika diminta.",
      },
      {
        title: "Isi keranjang",
        body: "Pilih produk dan ketik jumlahnya. Tekan Tambah Menu untuk memesan produk lain. Ketik keranjang untuk mengecek isi pesanan, atau hapus 1 untuk menghapus item pertama.",
      },
      {
        title: "Bayar dan simpan struk",
        body: "Cek totalnya, lalu pilih Fix & Bayar. Buka tautan pembayaran dan pilih QRIS, virtual account, atau e-wallet yang tersedia. Setelah pembayaran terverifikasi, struk LUNAS masuk ke chat Anda.",
      },
    ],
  },
];

export default function HowItWorksPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <LandingNavbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-36 sm:px-8 lg:pb-24">
        <header className="mb-9 sm:mb-12">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Cara kerja FinanceAI
          </h1>
          <nav aria-label="Pilih panduan" className="mt-4 flex flex-wrap gap-x-6">
            {guides.map((guide) => (
              <a
                key={guide.id}
                href={`#${guide.id}`}
                className="inline-flex min-h-11 items-center rounded-sm font-medium text-blue-700 underline decoration-blue-300 underline-offset-4 focus-visible:outline-2 dark:text-blue-400"
              >
                Panduan {guide.role}
              </a>
            ))}
          </nav>
        </header>

        <div className="grid items-start gap-12 md:grid-cols-2 md:gap-10 lg:gap-16">
          {guides.map((guide) => (
            <section
              key={guide.id}
              id={guide.id}
              aria-labelledby={`${guide.id}-title`}
              className="scroll-mt-32 border-t border-border pt-5"
            >
              <h2 id={`${guide.id}-title`} className="text-2xl font-semibold tracking-tight">
                <span className="mb-1 block text-sm font-semibold text-blue-700 dark:text-blue-400">
                  {guide.role}
                </span>
                {guide.title}
              </h2>
              <ol className="mt-7 list-decimal space-y-5 pl-6 marker:font-semibold marker:text-muted-foreground">
                {guide.steps.map((step) => (
                  <li key={step.title} className="pl-1">
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1 leading-relaxed text-muted-foreground">{step.body}</p>
                  </li>
                ))}
              </ol>
              {guide.id === "merchant" && (
                <div className="mt-6">
                  <details className="border-y border-border">
                    <summary className="cursor-pointer py-3 font-medium focus-visible:outline-2">
                      Tagihan, peringatan harga &amp; laporan mingguan
                    </summary>
                    <dl className="space-y-3 pb-4 text-sm leading-relaxed">
                      <div>
                        <dt className="font-semibold">Tagih pelanggan langsung</dt>
                        <dd>Ketik <strong>tagih</strong> diikuti nomor pelanggan, nominal, dan nama pesanan di chat bot untuk membuat tautan pembayaran.</dd>
                      </div>
                      <div>
                        <dt className="font-semibold">Pantau harga bahan</dt>
                        <dd>Atur ambang kenaikan di Edit Usaha. Cek peringatan di Beranda saat harga satuan bahan naik mencapai ambang itu.</dd>
                      </div>
                      <div>
                        <dt className="font-semibold">Tanya keuangan lewat WhatsApp</dt>
                        <dd>Ketik “Berapa pengeluaran hari ini?” atau kirim <strong>advisor</strong> untuk ringkasan dan saran mingguan. Untuk menyimpan laporan, pilih Export CSV atau Cetak / PDF di halaman Laporan.</dd>
                      </div>
                    </dl>
                  </details>
                  <Link href="/register" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-5 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-4">
                    Daftar sebagai merchant
                  </Link>
                </div>
              )}
            </section>
          ))}
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
