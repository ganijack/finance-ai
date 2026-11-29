"use client";

import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Moon, Sun } from "lucide-react";
import { MobileNav } from "./mobile-nav";
import { NotificationsPanel } from "./notifications-panel";

interface TopbarProps {
  title: string;
  description?: string;
  isAdmin?: boolean;
}

export function Topbar({ title, description, isAdmin }: TopbarProps) {
  const { theme, setTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/60 apple-glass px-4 sm:px-6 pt-safe">
      <MobileNav isAdmin={isAdmin} />
      <div className="flex-1 min-w-0">
        <h1 className="text-base sm:text-lg font-semibold tracking-tight truncate">
          {title}
        </h1>
        {description && (
          <p className="text-xs sm:text-sm text-muted-foreground hidden sm:block truncate">
            {description}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <div className="lg:hidden">
          <NotificationsPanel />
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="h-9 w-9 rounded-xl"
          aria-label="Toggle theme"
        >
          <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          <span className="sr-only">Toggle theme</span>
        </Button>
      </div>
    </header>
  );
}
