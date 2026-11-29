"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  Users,
  ToggleLeft,
  MessageSquareCode,
  ShieldCheck,
  LogOut,
  Activity,
  FileText,
  HeartPulse,
  History,
  Menu,
  Sun,
  Moon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const navItems = [
  { href: "/admin/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "User Management", icon: Users },
  { href: "/admin/ai-monitoring", label: "AI Monitoring", icon: Activity },
  { href: "/admin/prompts", label: "Prompt Manager", icon: MessageSquareCode },
  { href: "/admin/features", label: "Feature Flags", icon: ToggleLeft },
  { href: "/admin/audit", label: "Audit Logs", icon: FileText },
  { href: "/admin/activity", label: "Activity Logs", icon: History },
  { href: "/admin/health", label: "System Health", icon: HeartPulse },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
      <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-3">
        System Management
      </div>
      {navItems.map((item) => {
        const isActive =
          pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 select-none touch-manipulation active:scale-[0.98]",
              isActive
                ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
            )}
          >
            <item.icon
              className={cn(
                "h-4 w-4 shrink-0",
                isActive ? "text-blue-600 dark:text-blue-400" : ""
              )}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:fixed lg:inset-y-0 border-r border-border/60 bg-card/80 flex-col z-30">
        <div className="h-16 flex items-center justify-between px-5 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <span className="font-bold tracking-tight text-sm">
              Admin Portal
            </span>
          </div>
          {mounted && (
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-muted-foreground hover:text-foreground"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label="Toggle theme"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          )}
        </div>

        {renderNavLinks()}

        <div className="p-4 border-t border-border/60">
          <Button asChild variant="outline" className="w-full justify-center gap-2">
            <Link href="/dashboard">
              <LogOut className="h-4 w-4" />
              Exit Admin
            </Link>
          </Button>
        </div>
      </aside>

      {/* Mobile / Tablet Sticky Header */}
      <header className="lg:hidden sticky top-0 z-30 flex h-14 items-center justify-between px-4 border-b border-border/60 apple-glass pt-safe">
        <div className="flex items-center gap-2.5">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                aria-label="Open admin navigation"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 flex flex-col">
              <SheetHeader className="h-16 flex-row items-center gap-2.5 px-5 border-b border-border/60 space-y-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </div>
                <SheetTitle className="text-sm font-bold tracking-tight">
                  Admin Portal
                </SheetTitle>
              </SheetHeader>
              {renderNavLinks(() => setOpen(false))}
              <div className="p-4 border-t border-border/60 pb-safe">
                <Button
                  asChild
                  variant="outline"
                  className="w-full justify-center gap-2"
                  onClick={() => setOpen(false)}
                >
                  <Link href="/dashboard">
                    <LogOut className="h-4 w-4" />
                    Exit Admin
                  </Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="font-semibold text-sm tracking-tight">
              Admin Portal
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {mounted && (
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-muted-foreground hover:text-foreground"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label="Toggle theme"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          )}
          <Button asChild variant="ghost" size="sm" className="h-9 px-2.5 text-xs">
            <Link href="/dashboard">
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              Exit
            </Link>
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 min-w-0">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 pb-safe">
          {children}
        </div>
      </main>
    </div>
  );
}

