"use client";

import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import "./globals.css";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body>
        <div className="min-h-dvh flex flex-col items-center justify-center p-4 bg-background">
          <div className="mb-8">
            <BrandLogo />
          </div>
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-500/10 mb-6 border-4 border-red-500/20">
            <AlertTriangle className="h-10 w-10 text-red-500" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4 text-foreground text-center">
            Terjadi Kendala Sistem
          </h1>
          <p className="text-muted-foreground max-w-md text-center mb-8 text-sm sm:text-base">
            Maaf atas ketidaknyamanannya. Silakan muat ulang halaman atau kembali ke halaman utama.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Button onClick={() => reset()} variant="default">
              Coba Lagi
            </Button>
            <Button asChild variant="outline">
              <Link href="/">Ke Beranda</Link>
            </Button>
          </div>
        </div>
      </body>
    </html>
  );
}
