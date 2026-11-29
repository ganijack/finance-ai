"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  BarChart3,
  LayoutDashboard,
  Menu,
  Receipt,
  Settings,
  Scan,
  Lightbulb,
  MessageSquare,
  FileText,
  FileSpreadsheet,
  CalendarDays,
  MessageSquarePlus,
  ShieldCheck,
  History,
  Store,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
  SheetClose,
} from "@/components/ui/sheet";
import { BrandLogo } from "@/components/shared/brand-logo";
import { useState } from "react";
import { useLanguage } from "@/components/providers/language-provider";
import { TranslationKey } from "@/lib/i18n/en";

type NavItem = {
  href: string;
  labelKey: TranslationKey;
  icon: any;
};

const navItems: NavItem[] = [
  { href: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { href: "/ai", labelKey: "nav.aiInput", icon: MessageSquarePlus },
  { href: "/receipts", labelKey: "nav.receiptScanner", icon: Scan },
  { href: "/expenses", labelKey: "nav.manualInput", icon: Receipt },
  { href: "/all-transactions", labelKey: "nav.allTransactions", icon: History },
  { href: "/calendar", labelKey: "nav.calendar", icon: CalendarDays },
  { href: "/insights", labelKey: "nav.aiInsights", icon: Lightbulb },
  { href: "/chat", labelKey: "nav.askAi", icon: MessageSquare },
  { href: "/analytics", labelKey: "nav.analytics", icon: BarChart3 },
  { href: "/reports", labelKey: "nav.reports", icon: FileSpreadsheet },
  { href: "/wa-commerce", labelKey: "nav.waCommerce", icon: Store },
  { href: "/feedback", labelKey: "nav.feedback", icon: FileText },
  { href: "/settings", labelKey: "nav.settings", icon: Settings },
  { href: "/admin/dashboard", labelKey: "nav.adminPanel", icon: ShieldCheck },
];

export function MobileNav({ isAdmin }: { isAdmin?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { t } = useLanguage();

  const filteredNavItems = isAdmin
    ? navItems
    : navItems.filter((item) => item.href !== "/admin/dashboard");

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden h-9 w-9">
          <Menu className="h-5 w-5" />
          <span className="sr-only">Toggle menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="p-0 flex flex-col">
        <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
        <div className="flex h-16 items-center px-6 border-b border-border/60 shrink-0">
          <BrandLogo />
        </div>
        {/* Navigation */}
        <nav className="flex-1 flex flex-col space-y-1 p-3 overflow-y-auto pb-safe">
          {filteredNavItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
            return (
              <SheetClose asChild key={item.href}>
                <Link
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150 select-none touch-manipulation active:scale-[0.98]",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </Link>
              </SheetClose>
            );
          })}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
