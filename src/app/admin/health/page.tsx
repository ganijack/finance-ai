import { prisma } from "@/lib/prisma";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Activity,
  Database,
  ToggleLeft,
  Bell,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SystemHealthPage() {
  const start = Date.now();
  let dbConnected = true;
  let userCount = 0;
  let enabledFlagsCount = 0;
  let pendingReceiptsCount = 0;
  let unreadAlertsCount = 0;

  try {
    [
      userCount,
      enabledFlagsCount,
      pendingReceiptsCount,
      unreadAlertsCount,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.featureFlag.count({ where: { enabled: true } }),
      prisma.receipt.count({ where: { status: "PENDING" } }),
      prisma.notification.count({ where: { type: "ALERT", read: false } }),
    ]);
  } catch {
    dbConnected = false;
  }

  const dbLatencyMs = Date.now() - start;

  const metrics = [
    {
      title: "Database Status",
      value: dbConnected ? "Connected" : "Degraded",
      subtitle: `Query round-trip: ${dbLatencyMs}ms`,
      icon: Database,
      healthy: dbConnected,
    },
    {
      title: "Active Feature Flags",
      value: String(enabledFlagsCount),
      subtitle: "Enabled runtime toggles",
      icon: ToggleLeft,
      healthy: true,
    },
    {
      title: "Pending Receipts",
      value: String(pendingReceiptsCount),
      subtitle: "Awaiting OCR completion",
      icon: Activity,
      healthy: pendingReceiptsCount < 25,
    },
    {
      title: "Unread System Alerts",
      value: String(unreadAlertsCount),
      subtitle: `${userCount} total users in DB`,
      icon: Bell,
      healthy: unreadAlertsCount === 0,
    },
  ];

  const checks = [
    {
      name: "PostgreSQL / Prisma Connection",
      detail: dbConnected
        ? `Verified count query in ${dbLatencyMs}ms`
        : "Database connection failed",
      ok: dbConnected,
    },
    {
      name: "Supabase Auth Configuration",
      detail: process.env.NEXT_PUBLIC_SUPABASE_URL
        ? "NEXT_PUBLIC_SUPABASE_URL configured"
        : "Missing NEXT_PUBLIC_SUPABASE_URL",
      ok: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    },
    {
      name: "AI Provider Configuration",
      detail:
        process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY
          ? "AI API key present in environment"
          : "AI API key not detected in environment",
      ok: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          System Health
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base mt-1">
          Live database connectivity and environment diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Card key={metric.title} className="border-border/60">
              <CardContent className="p-5 flex flex-col justify-between h-full">
                <div className="flex justify-between items-start mb-4">
                  <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      metric.healthy
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                    }
                  >
                    {metric.healthy ? "Healthy" : "Attention"}
                  </Badge>
                </div>
                <div>
                  <h3 className="text-2xl font-bold tracking-tight tabular-nums mb-0.5">
                    {metric.value}
                  </h3>
                  <p className="text-sm font-medium">{metric.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {metric.subtitle}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base">Service Diagnostics</CardTitle>
          <CardDescription>
            Evaluated on page load against current runtime state
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {checks.map((check) => (
              <div
                key={check.name}
                className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-lg border border-border/60 bg-accent/20 gap-2"
              >
                <div className="flex items-start sm:items-center gap-3">
                  {check.ok ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
                  )}
                  <div>
                    <p className="text-sm font-medium">{check.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {check.detail}
                    </p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="w-fit text-xs border-border/60"
                >
                  {check.ok ? "Verified" : "Check Env"}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
