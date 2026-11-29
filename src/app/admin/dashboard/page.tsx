import { prisma } from "@/lib/prisma";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Users, Receipt, Brain, Activity } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  const [
    totalUsers,
    totalReceipts,
    totalExpenses,
    activeAlerts,
    sourceBreakdown,
    recentUsers,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.receipt.count(),
    prisma.expense.count(),
    prisma.notification.count({ where: { type: "ALERT", read: false } }),
    prisma.expense.groupBy({
      by: ["source"],
      _count: { _all: true },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const countBySource = (src: string) =>
    sourceBreakdown.find((item) => item.source === src)?._count._all ?? 0;

  const manualCount = countBySource("MANUAL");
  const aiCount = countBySource("AI");
  const receiptCount = countBySource("RECEIPT");
  const safeTotal = Math.max(totalExpenses, 1);

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          System Overview
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base mt-1">
          Live operational metrics recorded in the database.
        </p>
      </div>

      <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Registered Users
            </CardTitle>
            <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{totalUsers}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Total accounts in directory
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Receipts Processed
            </CardTitle>
            <Receipt className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{totalReceipts}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Total documents parsed
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Transactions
            </CardTitle>
            <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{totalExpenses}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Recorded across all users
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active System Alerts
            </CardTitle>
            <Brain className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{activeAlerts}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Unread alert notifications
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base">
              Transaction Ingestion Breakdown
            </CardTitle>
            <CardDescription>
              Distribution of transactions by entry method
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              {
                label: "Manual Entry",
                count: manualCount,
                color: "bg-blue-600",
              },
              {
                label: "AI Natural Language",
                count: aiCount,
                color: "bg-emerald-600",
              },
              {
                label: "Receipt OCR",
                count: receiptCount,
                color: "bg-amber-500",
              },
            ].map((item) => {
              const pct =
                totalExpenses === 0
                  ? 0
                  : Math.round((item.count / safeTotal) * 100);
              return (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{item.label}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.color} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base">Recent Users</CardTitle>
            <CardDescription>
              Latest accounts registered in the system
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentUsers.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No users registered yet.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {recentUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between py-2.5 gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{u.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0">
                      {u.role}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
