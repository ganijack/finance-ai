"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils";

const navLinks = [
  { label: "Fitur", href: "/#features" },
  { label: "Cara Kerja", href: "/how-it-works" },
  { label: "Tentang Kami", href: "/about" },
];

export function LandingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 pt-safe transition-[background-color,border-color,box-shadow] duration-200 ease-out",
        scrolled
          ? "apple-glass border-b border-border/60 shadow-xs"
          : "bg-background/70 backdrop-blur-md border-b border-transparent"
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Mobile: logo + actions row */}
        <div className="flex md:hidden items-center justify-between h-14 gap-2">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label="Ganti tema tampilan"
              className="h-9 w-9 rounded-xl"
            >
              <Sun className="h-4 w-4 rotate-0 scale-100 transition-transform dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-transform dark:rotate-0 dark:scale-100" />
            </Button>
            <Button variant="ghost" size="sm" asChild className="h-9 px-2.5 text-xs">
              <Link href="/login">Masuk</Link>
            </Button>
            <Button size="sm" asChild className="h-9 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs">
              <Link href="/register">Coba Gratis</Link>
            </Button>
          </div>
        </div>

        {/* Mobile: nav links row with comfortable touch targets */}
        <nav aria-label="Navigasi utama mobile" className="flex md:hidden items-center justify-center gap-1 pb-2 border-t border-border/40 pt-1.5">
          {navLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="px-3 py-1.5 min-h-9 inline-flex items-center text-xs font-medium text-muted-foreground hover:text-foreground active:scale-[0.97] transition-[color,transform,background-color] duration-100 ease-out rounded-lg hover:bg-accent/60"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Desktop: all in one row */}
        <div className="hidden md:flex items-center justify-between h-16">
          <Link href="/" className="flex items-center">
            <BrandLogo />
          </Link>

          <nav aria-label="Navigasi utama" className="flex items-center gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="px-3.5 py-2 text-sm text-muted-foreground hover:text-foreground active:scale-[0.97] transition-[color,transform,background-color] duration-100 ease-out rounded-xl hover:bg-accent/60 font-medium"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label="Ganti tema tampilan"
              className="h-9 w-9 rounded-xl"
            >
              <Sun className="h-4 w-4 rotate-0 scale-100 transition-transform dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-transform dark:rotate-0 dark:scale-100" />
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Masuk</Link>
            </Button>
            <Button size="sm" asChild className="bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs px-4">
              <Link href="/register">Coba Gratis</Link>
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
