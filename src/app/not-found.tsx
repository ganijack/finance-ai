import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/shared/brand-logo";
import { FileQuestion } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center p-4 bg-background">
      <div className="mb-8">
        <BrandLogo />
      </div>
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 mb-6">
        <FileQuestion className="h-10 w-10 text-primary" />
      </div>
      <h1 className="text-5xl sm:text-6xl font-bold tracking-tight mb-2 text-foreground tabular-nums">
        404
      </h1>
      <h2 className="text-xl sm:text-2xl font-semibold mb-4 text-foreground">
        Halaman Tidak Ditemukan
      </h2>
      <p className="text-muted-foreground max-w-md text-center mb-8 text-sm sm:text-base">
        Maaf, halaman yang Anda cari tidak tersedia atau telah dipindahkan.
      </p>
      <div className="flex flex-wrap gap-3 justify-center">
        <Button asChild variant="default">
          <Link href="/dashboard">Ke Dashboard</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Ke Beranda</Link>
        </Button>
      </div>
    </div>
  );
}
