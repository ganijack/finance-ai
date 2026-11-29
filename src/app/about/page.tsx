"use client";

import { LandingNavbar } from "@/components/landing/navbar";
import { LandingFooter } from "@/components/landing/footer";
import { motion } from "framer-motion";
import {
  Mic,
  ScanLine,
  BellRing,
  Store,
  FileSpreadsheet,
  CheckCircle2,
} from "lucide-react";

const springTransition = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.45,
};

const capabilityHighlights = [
  {
    icon: Mic,
    title: "Voice Note (VN) & Chat Santai Multi-Transaksi",
    description:
      "Cukup kirim Voice Note (VN) atau chat WhatsApp dengan bahasa sehari-hari maupun dialek lokal. AI mentranskripsi suara, memecah banyak transaksi sekaligus, serta memisahkan Pemasukan vs Pengeluaran dan Usaha vs Pribadi secara otomatis.",
    example:
      '"Tadi beli minyak goreng 2 liter 36rb sama laku es kopi 4 gelas 60rb tunai"',
  },
  {
    icon: ScanLine,
    title: "Pemindaian Struk Per Baris Item & Konfirmasi HITL",
    description:
      "Unggah foto atau PDF struk belanja dari web maupun WhatsApp untuk mengekstrak setiap baris item beserta harga bersih per unit setelah diskon. Sebelum tercatat, bot mengirim draft dengan tombol Setuju, Edit via chat koreksi, atau Batal agar kendali tetap di tangan Anda.",
  },
  {
    icon: BellRing,
    title: "Peringatan Kenaikan Harga Bahan Baku (COGS Alert)",
    description:
      "Setiap pembelian bahan baku (HPP/COGS) direkam histori harga satuannya. Jika harga pemasok naik melewati ambang batas yang Anda tentukan, FinanceAI langsung mengirim peringatan ke WhatsApp dan dashboard agar margin usaha tetap terjaga.",
  },
  {
    icon: Store,
    title: "WA Commerce Multi-Merchant & Rekonsiliasi MDR Otomatis",
    description:
      "Setiap usaha memiliki tautan khusus WhatsApp (TOKO) dan QR Code untuk bio media sosial atau meja kasir. Pesanan pelanggan dibayar melalui Midtrans (QRIS, E-Wallet, Virtual Account) dan sistem otomatis memecah Gross Sales, potongan MDR, hingga Net Bank Payout.",
  },
  {
    icon: FileSpreadsheet,
    title: "Laporan Laba Rugi Bankable & Penasihat Mingguan",
    description:
      "Nikmati laporan Laba Rugi dan Arus Kas deterministik dengan filter Usaha atau Pribadi yang siap diekspor, dilengkapi Penasihat Mingguan otomatis dan tanya-jawab keuangan di WhatsApp berisi ringkasan laba bersih, tren mingguan, dan saran menjaga margin.",
  },
];

const techStack = [
  "Next.js",
  "TypeScript",
  "Tailwind CSS",
  "Prisma ORM",
  "PostgreSQL",
  "Supabase",
  "Midtrans",
  "WhatsApp Business Cloud API",
  "Google Gemini AI",
];

export default function AboutPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col selection:bg-blue-500/20">
      <LandingNavbar />

      <main className="flex-1 pt-28 pb-16 sm:pt-32 sm:pb-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={springTransition}
          >
            <article className="max-w-none space-y-8">
              <header className="border-b border-border pb-6">
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-foreground mb-3">
                  Tentang FinanceAI
                </h1>
                <h2 className="text-lg sm:text-2xl font-semibold text-blue-600 dark:text-blue-400">
                  Pembukuan Multimodal (Chat, VN &amp; Struk) serta Otomasi WA Commerce UMKM
                </h2>
              </header>

              <div className="space-y-6 text-base sm:text-lg text-muted-foreground leading-relaxed">
                <p>
                  FinanceAI dirancang untuk membantu pelaku UMKM dan individu mencatat pemasukan, pengeluaran, memantau harga bahan baku, serta melayani pesanan pelanggan melalui WhatsApp tanpa perlu menyalin data secara manual ke buku kas atau spreadsheet.
                </p>

                <p>
                  Banyak pemilik usaha menghabiskan waktu setiap malam untuk mencocokkan chat pesanan, potongan biaya QRIS/E-Wallet, dan tumpukan struk belanja. FinanceAI menggabungkan pencatatan multimodal berbasis AI, verifikasi merchant (Human-in-the-Loop), dan pembukuan deterministik agar arus kas usaha dan pribadi selalu rapi secara real-time.
                </p>

                {/* Core Capabilities */}
                <section aria-labelledby="capabilities-heading" className="space-y-4 my-6">
                  <h3
                    id="capabilities-heading"
                    className="text-xl sm:text-2xl font-semibold text-foreground"
                  >
                    Apa Saja yang Bisa Dilakukan FinanceAI?
                  </h3>

                  <div className="space-y-4">
                    {capabilityHighlights.map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.title}
                          className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs space-y-2.5"
                        >
                          <div className="flex items-start gap-3.5">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400">
                              <Icon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 space-y-1.5">
                              <h4 className="text-base sm:text-lg font-semibold text-foreground">
                                {item.title}
                              </h4>
                              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                                {item.description}
                              </p>
                              {item.example && (
                                <p className="pt-1">
                                  <span className="inline-block text-sm text-blue-600 dark:text-blue-400 font-medium bg-blue-500/10 px-2.5 py-1 rounded-lg">
                                    {item.example}
                                  </span>
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Additional Platform Capabilities */}
                <section className="bg-muted/30 border border-border rounded-2xl p-5 sm:p-6 space-y-3">
                  <h3 className="text-base sm:text-lg font-semibold text-foreground">
                    Fitur Pendukung Lainnya di Dashboard
                  </h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm sm:text-base text-muted-foreground">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-1 shrink-0" />
                      <span>Tanya AI (Ask AI) &amp; Insight Keuangan berbasis histori transaksi Anda</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-1 shrink-0" />
                      <span>Kalender Transaksi, Analitik Kategori &amp; Ekspor PDF/Excel/CSV</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-1 shrink-0" />
                      <span>Dukungan Multi-Mata Uang (konversi kurs otomatis) &amp; Bahasa ID/EN</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-1 shrink-0" />
                      <span>Mode Terang &amp; Gelap serta tampilan responsif di ponsel maupun desktop</span>
                    </li>
                  </ul>
                </section>

                {/* Tech Stack */}
                <section aria-labelledby="stack-heading" className="space-y-3 pt-2">
                  <h3
                    id="stack-heading"
                    className="text-lg sm:text-xl font-semibold text-foreground"
                  >
                    Arsitektur &amp; Teknologi
                  </h3>
                  <p className="text-sm sm:text-base">
                    Dibangun dengan arsitektur hybrid di mana AI menangani pemahaman bahasa, suara, dan gambar, sementara perhitungan laba rugi, MDR, dan kenaikan HPP dihitung secara deterministik di server:
                  </p>
                  <ul className="flex flex-wrap gap-2 pt-1" aria-label="Teknologi yang digunakan">
                    {techStack.map((item) => (
                      <li
                        key={item}
                        className="text-xs sm:text-sm font-medium text-foreground bg-secondary border border-border px-3 py-1.5 rounded-lg"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>

                <blockquote className="border-l-4 border-blue-600 pl-4 py-1 mt-6 italic text-foreground">
                  FinanceAI hadir bukan untuk menggantikan kendali Anda atas keuangan, melainkan memangkas pekerjaan berulang agar Anda bisa fokus mengembangkan usaha.
                </blockquote>
              </div>
            </article>
          </motion.div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
