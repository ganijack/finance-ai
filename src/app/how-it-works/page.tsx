"use client";

import Link from "next/link";
import { LandingNavbar } from "@/components/landing/navbar";
import { LandingFooter } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { MessageSquareText, BarChart3, ScanLine, Send, Coffee } from "lucide-react";

const springTransition = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.45,
};

export default function HowItWorksPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col selection:bg-blue-500/20">
      <LandingNavbar />

      <main className="flex-1 pt-28 pb-16 sm:pt-32 sm:pb-24 overflow-hidden">
        {/* Hero Section */}
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center mb-16 sm:mb-24">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={springTransition}
          >
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-5">
              Cara Kerja <span className="text-blue-600 dark:text-blue-400">FinanceAI</span>
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Pencatatan keuangan bisnis dan pesanan WhatsApp dirancang praktis.
              Cukup kirim pesan atau unggah foto struk, dan sistem merangkum semuanya ke laporan Anda.
            </p>
          </motion.div>
        </div>

        {/* Feature 1: Natural Text Input */}
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20 sm:mb-28">
          <div className="grid lg:grid-cols-2 gap-10 lg:gap-20 items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={springTransition}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 mb-5">
                <MessageSquareText className="h-6 w-6" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold mb-4">1. Catat dengan Kalimat Biasa</h2>
              <p className="text-muted-foreground text-base sm:text-lg mb-6 leading-relaxed">
                Tidak perlu mengisi banyak kolom formulir. Cukup tuliskan pengeluaran atau pemasukan dengan bahasa sehari-hari, lalu periksa hasil kategorisasi sebelum disimpan.
              </p>
              <ul className="space-y-3">
                {[
                  "Mendukung bahasa Indonesia maupun Inggris sehari-hari",
                  "Mendeteksi nominal, tanggal, dan kategori secara otomatis",
                  "Dapat mencatat beberapa transaksi sekaligus dalam satu kalimat",
                ].map((item, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm font-medium">
                    <div className="h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* CSS Mockup for Input */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ ...springTransition, delay: 0.08 }}
              className="relative rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-md"
            >
              <div className="space-y-4">
                <div className="flex justify-end">
                  <div className="bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 max-w-[85%] shadow-xs">
                    <p className="text-sm">Makan siang di warteg tadi habis 35rb</p>
                  </div>
                </div>
                <div className="flex justify-start">
                  <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-3 max-w-[85%] border border-border shadow-xs">
                    <p className="text-sm font-medium text-foreground mb-1.5">Transaksi Terbaca</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 bg-background px-2 py-1 rounded-md border border-border">
                        <Coffee className="h-3 w-3 text-amber-500" /> Makanan &amp; Minuman
                      </span>
                      <span className="font-mono text-foreground font-semibold tabular-nums">Rp 35.000</span>
                    </div>
                  </div>
                </div>
                <div className="mt-6 flex items-center gap-2 bg-background border border-border rounded-full p-2 pl-4">
                  <p className="text-sm text-muted-foreground flex-1 truncate">Ketik pengeluaran Anda...</p>
                  <div className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
                    <Send className="h-4 w-4 text-white ml-0.5" />
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Feature 2: Receipt Scanner */}
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20 sm:mb-28">
          <div className="grid lg:grid-cols-2 gap-10 lg:gap-20 items-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ ...springTransition, delay: 0.08 }}
              className="relative rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-md order-2 lg:order-1"
            >
              <div className="relative aspect-[3/4] max-w-[320px] mx-auto bg-background rounded-xl border border-border overflow-hidden flex items-center justify-center group">
                <img
                  src="/struk.jpg"
                  alt="Contoh struk belanja yang dipindai"
                  className="absolute inset-0 w-full h-full object-cover object-top opacity-90"
                />
                <div className="absolute inset-0 bg-emerald-500/5 pointer-events-none" />
                <motion.div
                  className="absolute left-0 right-0 h-0.5 bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)]"
                  animate={{ top: ["5%", "95%", "5%"] }}
                  transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={springTransition}
              className="order-1 lg:order-2"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mb-5">
                <ScanLine className="h-6 w-6" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold mb-4">2. Pindai Foto Struk Belanja</h2>
              <p className="text-muted-foreground text-base sm:text-lg mb-6 leading-relaxed">
                Punya struk belanja fisik? Ambil foto atau unggah gambarnya. Sistem akan membaca nama toko, tanggal, daftar barang, dan total harga untuk langsung Anda tinjau.
              </p>
              <ul className="space-y-3">
                {[
                  "Mendukung format foto JPG, PNG, maupun dokumen PDF",
                  "Mengekstrak rincian per item beserta total belanja",
                  "Dilengkapi halaman tinjauan sebelum disimpan ke pembukuan",
                ].map((item, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm font-medium">
                    <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>
        </div>

        {/* Feature 3: Automated Dashboard */}
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-10 lg:gap-20 items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={springTransition}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 mb-5">
                <BarChart3 className="h-6 w-6" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold mb-4">3. Laporan &amp; Analisis Otomatis</h2>
              <p className="text-muted-foreground text-base sm:text-lg mb-6 leading-relaxed">
                Seluruh transaksi dari input teks, pindaian struk, maupun pesanan WhatsApp yang lunas langsung tersusun dalam grafik arus kas dan distribusi kategori.
              </p>
              <ul className="space-y-3 mb-8">
                {[
                  "Rekap pemasukan, pengeluaran, dan saldo bersih harian hingga tahunan",
                  "Ekspor laporan ke format Excel, PDF, CSV, atau JSON",
                  "Ringkasan kesehatan arus kas dan rekomendasi penghematan",
                ].map((item, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm font-medium">
                    <div className="h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
              <Button size="lg" asChild className="bg-blue-600 hover:bg-blue-700 text-white font-medium h-11 px-6">
                <Link href="/register">Mulai Gunakan FinanceAI</Link>
              </Button>
            </motion.div>

            {/* CSS Mockup for Dashboard */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ ...springTransition, delay: 0.08 }}
              className="relative rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-md"
            >
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-background border border-border rounded-xl p-4">
                    <p className="text-xs text-muted-foreground mb-1">Total Pengeluaran</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums">Rp 3.500.000</p>
                  </div>
                  <div className="bg-background border border-border rounded-xl p-4">
                    <p className="text-xs text-muted-foreground mb-1">Estimasi Akhir Bulan</p>
                    <p className="text-lg sm:text-xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">Rp 4.200.000</p>
                  </div>
                </div>

                <div className="bg-background border border-border rounded-xl p-4 h-32 flex items-end gap-2 justify-between">
                  {[40, 60, 45, 80, 55, 90, 70].map((h, i) => (
                    <div key={i} className="w-full rounded-t-md bg-blue-600/70" style={{ height: `${h}%` }} />
                  ))}
                </div>

                <div className="bg-muted/50 border border-border rounded-xl p-3 flex items-start gap-3">
                  <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    <strong className="text-foreground">Catatan Arus Kas:</strong> Biaya operasional minggu ini meningkat 15%. Pastikan rekap pengeluaran bahan baku sudah tercatat lengkap.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
