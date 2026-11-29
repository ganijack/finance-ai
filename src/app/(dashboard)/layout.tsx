import { Sidebar } from "@/components/layout/sidebar";
import { AnnouncementBanner } from "@/components/shared/announcement-banner";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { DashboardHeader } from "@/components/layout/dashboard-header";
import { DashboardProviders } from "@/components/providers/dashboard-providers";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Sync user to our database so it appears in Prisma Studio
  const metaFullName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim() || null
      : null;
  const metaUsername =
    typeof user.user_metadata?.username === "string"
      ? user.user_metadata.username.trim().replace(/^@+/, "") || null
      : null;

  let safeUsername: string | null = null;
  if (metaUsername) {
    const existingWithUsername = await prisma.user.findUnique({
      where: { username: metaUsername },
      select: { id: true },
    });
    if (!existingWithUsername || existingWithUsername.id === user.id) {
      safeUsername = metaUsername;
    }
  }

  const dbUser = await prisma.user.upsert({
    where: { id: user.id },
    update: {
      email: user.email || "",
      ...(metaFullName ? { name: metaFullName } : {}),
      ...(safeUsername ? { username: safeUsername } : {}),
    },
    create: {
      id: user.id,
      email: user.email || "",
      name: metaFullName,
      username: safeUsername,
      role: "USER", // Default to USER
    },
  });

  const isAdmin = dbUser.role === "ADMIN";

  if (dbUser.role === "BANNED") {
    redirect("/forbidden");
  }

  return (
    <div className="min-h-dvh bg-background">
      <AnnouncementBanner />
      <Sidebar isAdmin={isAdmin} />
      <main className="lg:pl-64 flex flex-col min-h-dvh">
        <DashboardHeader isAdmin={isAdmin} />
        <DashboardProviders>
          {children}
        </DashboardProviders>
      </main>
    </div>
  );
}
