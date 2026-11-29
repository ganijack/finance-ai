"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";

const springTransition = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.45,
};

export function HeroSection() {
  return (
    <section className="relative min-h-[88dvh] flex items-center overflow-hidden pt-24 md:pt-20">
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24 w-full">
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          {/* Left - Content */}
          <div className="text-center lg:text-left">
            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={springTransition}
              className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-5 sm:mb-6"
            >
              Kelola Bisnis Lebih Rapi dengan{" "}
              <br className="hidden sm:block" />
              WhatsApp &amp;{" "}
              <span className="text-blue-600 dark:text-blue-400">AI</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springTransition, delay: 0.06 }}
              className="text-base sm:text-xl text-muted-foreground max-w-lg mx-auto lg:mx-0 mb-8 leading-relaxed"
            >
              Otomatisasi pencatatan transaksi, konfirmasi pembayaran, dan laporan keuangan bisnis langsung dari percakapan WhatsApp Anda.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springTransition, delay: 0.12 }}
              className="flex flex-col sm:flex-row items-center gap-3 justify-center lg:justify-start"
            >
              <Button size="lg" asChild className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-medium h-12 px-8 text-base shadow-sm">
                <Link href="/register">
                  Coba Gratis
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="w-full sm:w-auto h-12 px-8 text-base">
                <Link href="/how-it-works">
                  Lihat Cara Kerja
                </Link>
              </Button>
            </motion.div>
          </div>

          {/* Right - Hero Image Mockup (visible on all screen sizes) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...springTransition, delay: 0.16 }}
            className="flex justify-center relative mt-2 lg:mt-0 px-2 sm:px-6"
          >
            <div className="relative w-full max-w-[260px] sm:max-w-[300px] lg:max-w-[320px]">
              <div className="relative w-full aspect-[3/4] rounded-[2rem] border border-border bg-card overflow-hidden shadow-xl">
                <Image
                  src="/landing-hero.jpg"
                  alt="Simulasi percakapan bot WhatsApp FinanceAI"
                  fill
                  sizes="(max-width: 640px) 260px, (max-width: 1024px) 300px, 320px"
                  className="object-cover"
                  priority
                />
              </div>

              {/* Floating info badges — anchored within viewport on mobile */}
              <div className="absolute -right-2 sm:-right-6 top-8 sm:top-14 bg-card/95 border border-border rounded-xl p-2.5 sm:p-3 shadow-md">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-full bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-semibold text-xs shrink-0">
                    ✓
                  </div>
                  <div>
                    <p className="text-xs font-semibold">Pesanan Masuk</p>
                    <p className="text-[11px] text-muted-foreground">Otomatis diproses</p>
                  </div>
                </div>
              </div>

              <div className="absolute -left-2 sm:-left-6 bottom-10 sm:bottom-20 bg-card/95 border border-border rounded-xl p-2.5 sm:p-3 shadow-md">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-full bg-blue-500/15 flex items-center justify-center text-blue-600 dark:text-blue-400 font-semibold text-xs shrink-0 tabular-nums">
                    Rp
                  </div>
                  <div>
                    <p className="text-xs font-semibold">Tercatat ke Laporan</p>
                    <p className="text-[11px] text-muted-foreground">Sinkronisasi langsung</p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
