import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export const dynamic = "force-dynamic";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-16 pt-safe pb-safe">
      <div className="w-full max-w-[420px] mb-4 flex items-center justify-between md:mb-0 md:max-w-none md:w-auto">
        <div className="md:absolute md:left-8 md:top-8">
          <Button
            variant="ghost"
            asChild
            className="text-muted-foreground hover:text-foreground -ml-2 md:ml-0"
          >
            <Link href="/">
              <ChevronLeft className="mr-2 h-4 w-4" />
              Back to home
            </Link>
          </Button>
        </div>
        <div className="md:absolute md:right-8 md:top-8">
          <ThemeToggle />
        </div>
      </div>
      <div className="w-full max-w-[420px] animate-fade-in">{children}</div>
    </div>
  );
}
