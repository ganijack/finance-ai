"use client";

import { LandingNavbar } from "@/components/landing/navbar";
import { LandingFooter } from "@/components/landing/footer";
import ProfileCard from "@/components/ProfileCard";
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
      "Setiap usaha memiliki tautan khusus WhatsApp (TOKO) untuk bio media sosial atau QR meja. Pesanan pelanggan dibayar melalui Midtrans (QRIS, E-Wallet, Virtual Account) dan sistem otomatis memecah Gross Sales, potongan MDR, hingga Net Bank Payout.",
  },
  {
    icon: FileSpreadsheet,
    title: "Laporan Laba Rugi Bankable & Penasihat Mingguan",
    description:
      "Nikmati laporan Laba Rugi dan Arus Kas deterministik dengan filter Usaha atau Pribadi yang siap diekspor, dilengkapi Penasihat Mingguan otomatis ke WhatsApp berisi ringkasan laba bersih, tren mingguan, dan saran menjaga margin.",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col selection:bg-blue-500/20">
      <LandingNavbar />

      <main className="flex-1 pt-28 pb-16 sm:pt-32 sm:pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
            {/* Creator Profile - Sticky on Desktop */}
            <div className="lg:col-span-4 lg:sticky lg:top-28 flex flex-col items-center">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={springTransition}
                className="w-full flex justify-center"
              >
                <ProfileCard
                  avatarUrl="/profile.png"
                  miniAvatarUrl="/profile.png"
                  name="Thoriq Abdillah F.K."
                  title="Software & AI Engineer"
                  handle="ganijack"
                  status="Pengembang FinanceAI"
                  contactText="LinkedIn"
                  enableTilt={true}
                  behindGlowEnabled={true}
                  behindGlowColor="rgba(37, 99, 235, 0.35)"
                  innerGradient="linear-gradient(145deg, #1e3a8a80 0%, #2563eb44 100%)"
                  onContactClick={() => {
                    window.open(
                      "https://www.linkedin.com/in/thoriq-abdillah-falian-kusuma-433615289/",
                      "_blank"
                    );
                  }}
                />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...springTransition, delay: 0.12 }}
                className="flex flex-wrap items-center justify-center gap-3 mt-6"
              >
                <a
                  href="https://github.com/ganijack"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 min-h-10 px-4 py-2 rounded-xl bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 active:scale-[0.97] transition-[transform,background-color] duration-100"
                >
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
                  </svg>
                  GitHub
                </a>
                <a
                  href="https://www.linkedin.com/in/thoriq-abdillah-falian-kusuma-433615289/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 min-h-10 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 active:scale-[0.97] transition-[transform,background-color] duration-100"
                >
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                  </svg>
                  LinkedIn
                </a>
              </motion.div>
            </div>

            {/* Content Article */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springTransition, delay: 0.08 }}
              className="lg:col-span-8"
            >
              <article className="max-w-none space-y-6">
                <div>
                  <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-foreground mb-3">
                    Tentang FinanceAI
                  </h1>
                  <h2 className="text-lg sm:text-2xl font-semibold text-blue-600 dark:text-blue-400 border-b border-border pb-4">
                    Pembukuan Multimodal (Chat, VN &amp; Struk) serta Otomasi WA Commerce UMKM
                  </h2>
                </div>

                <div className="space-y-5 text-base sm:text-lg text-muted-foreground leading-relaxed">
                  <p>
                    FinanceAI dirancang untuk membantu pelaku UMKM dan individu mencatat pemasukan, pengeluaran, memantau harga bahan baku, serta melayani pesanan pelanggan melalui WhatsApp tanpa perlu menyalin data secara manual ke buku kas atau spreadsheet.
                  </p>

                  <p>
                    Banyak pemilik usaha menghabiskan waktu setiap malam untuk mencocokkan chat pesanan, potongan biaya QRIS/E-Wallet, dan tumpukan struk belanja. FinanceAI menggabungkan pencatatan multimodal berbasis AI, verifikasi merchant (Human-in-the-Loop), dan pembukuan deterministik agar arus kas usaha dan pribadi selalu rapi secara real-time.
                  </p>

                  {/* Core Capabilities */}
                  <div className="space-y-4 my-6">
                    <h3 className="text-xl sm:text-2xl font-semibold text-foreground">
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
                  </div>

                  {/* Additional Platform Capabilities */}
                  <div className="bg-muted/30 border border-border rounded-2xl p-5 sm:p-6 space-y-3">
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
                  </div>

                  <p>
                    Platform ini dibangun menggunakan{" "}
                    <strong className="text-foreground">
                      Next.js, TypeScript, Tailwind CSS, Prisma ORM, PostgreSQL, Supabase, Midtrans, WhatsApp Business Cloud API, dan Google Gemini AI
                    </strong>
                    , dengan arsitektur hybrid di mana AI menangani pemahaman bahasa/suara/gambar sedangkan perhitungan laba rugi, MDR, dan kenaikan HPP dihitung secara deterministik di server.
                  </p>

                  <blockquote className="border-l-4 border-blue-600 pl-4 py-1 mt-6 italic text-foreground">
                    FinanceAI hadir bukan untuk menggantikan kendali Anda atas keuangan, melainkan memangkas pekerjaan berulang agar Anda bisa fokus mengembangkan usaha.
                  </blockquote>
                </div>
              </article>
            </motion.div>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
