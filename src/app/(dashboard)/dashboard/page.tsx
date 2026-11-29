"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatCards } from "@/components/dashboard/stat-cards";
import { SpendingChart } from "@/components/dashboard/spending-chart";
import { CategoryChart } from "@/components/dashboard/category-chart";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { useExpenseStats } from "@/hooks/use-expenses";
import type { Expense } from "@/types";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Lightbulb,
  SlidersHorizontal,
} from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  createdAt: string;
}

function isCogsAlertNotification(n: NotificationItem): boolean {
  const type = (n.type || "").toUpperCase();
  if (type === "WARNING" || type === "ALERT") return true;
  const text = `${n.title} ${n.message}`.toLowerCase();
  return /cogs|hpp|bahan|harga|naik|supplier|margin/.test(text);
}

function formatAlertDate(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function DashboardPage() {
  const { stats, loading: statsLoading } = useExpenseStats();
  const { t } = useLanguage();
  const [recentExpenses, setRecentExpenses] = useState<Expense[]>([]);
  const [recentLoading, setRecentLoading] = useState(true);

  const [cogsAlerts, setCogsAlerts] = useState<NotificationItem[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState(false);

  useEffect(() => {
    const fetchRecent = async () => {
      try {
        const res = await fetch(
          "/api/expenses?limit=5&sortField=date&sortOrder=desc&dateFilter=this-month"
        );
        if (res.ok) {
          const data = await res.json();
          setRecentExpenses(data.expenses);
        }
      } catch (error) {
        console.error("Error fetching recent expenses:", error);
      } finally {
        setRecentLoading(false);
      }
    };

    const fetchCogsAlerts = async () => {
      try {
        const res = await fetch("/api/notifications");
        if (!res.ok) {
          setAlertsError(true);
          return;
        }
        const data: NotificationItem[] = await res.json();
        const filtered = (Array.isArray(data) ? data : [])
          .filter(isCogsAlertNotification)
          .slice(0, 3);
        setCogsAlerts(filtered);
      } catch (error) {
        console.error("Error fetching COGS notifications:", error);
        setAlertsError(true);
      } finally {
        setAlertsLoading(false);
      }
    };

    fetchRecent();
    fetchCogsAlerts();
  }, []);

  return (
    <div className="flex flex-col">
      <div className="flex-1 p-4 sm:p-6 space-y-6">
        {/* Top Insights Row: AI Coach + COGS Alerts Widget */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="shadow-xs border-border/60 rounded-2xl flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-lg">
                    {t("dashboard.aiCoach")}
                  </CardTitle>
                  <CardDescription>{t("dashboard.aiCoachDesc")}</CardDescription>
                </div>
                <Button
                  size="sm"
                  asChild
                  className="h-9 gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shrink-0"
                >
                  <Link href="/reports">
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>Laporan</span>
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              <div className="bg-blue-600/10 text-blue-700 dark:text-blue-400 p-4 rounded-xl text-sm border border-blue-600/20 flex gap-3 items-start">
                <Lightbulb className="h-5 w-5 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{t("dashboard.aiCoachMsg")}</p>
              </div>
            </CardContent>
          </Card>

          {/* Compact COGS Price Hike Alerts Widget */}
          <Card className="shadow-xs border-border/60 rounded-2xl flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg">
                      Peringatan Harga Bahan Baku (COGS)
                    </CardTitle>
                    {!alertsLoading && cogsAlerts.length > 0 && (
                      <Badge
                        variant="secondary"
                        className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/25 text-xs tabular-nums"
                      >
                        {cogsAlerts.length}
                      </Badge>
                    )}
                  </div>
                  <CardDescription>
                    Deteksi kenaikan HPP terbaru untuk menjaga margin usaha UMKM
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="icon"
                    asChild
                    className="h-9 w-9"
                    title="Atur ambang alert COGS"
                  >
                    <Link
                      href="/wa-commerce/edit"
                      aria-label="Atur ambang peringatan harga bahan baku"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild className="h-9 gap-1.5">
                    <Link href="/reports">
                      <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span>Cek Margin</span>
                    </Link>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              {alertsLoading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-14 w-full rounded-xl" />
                  <Skeleton className="h-14 w-full rounded-xl" />
                </div>
              ) : alertsError ? (
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3.5 text-xs text-rose-700 dark:text-rose-400">
                  Gagal memuat notifikasi kenaikan harga bahan baku.
                </div>
              ) : cogsAlerts.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-foreground">
                      Harga bahan baku terkendali
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Belum ada lonjakan HPP melewati ambang peringatan. Pantau margin lengkap di halaman Laporan Keuangan.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {cogsAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 flex items-start gap-3"
                    >
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {alert.title}
                          </p>
                          <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                            {formatAlertDate(alert.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2 leading-relaxed">
                          {alert.message}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Stat Cards */}
        <StatCards
          totalBalance={stats?.totalBalance ?? 0}
          totalIncome={stats?.totalIncome ?? 0}
          totalExpense={stats?.totalExpense ?? 0}
          thisMonth={stats?.thisMonth ?? 0}
          today={stats?.today ?? 0}
          thisYear={stats?.thisYear ?? 0}
          loading={statsLoading}
        />

        {/* Charts */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <SpendingChart
            data={stats?.monthlyTrend ?? []}
            loading={statsLoading}
          />
          <CategoryChart
            data={stats?.categoryBreakdown ?? []}
            loading={statsLoading}
          />
        </div>

        {/* Recent Transactions */}
        <RecentTransactions
          expenses={recentExpenses}
          loading={recentLoading}
        />
      </div>
    </div>
  );
}
