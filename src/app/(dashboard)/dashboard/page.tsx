"use client";

import { useEffect, useState } from "react";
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
import { Lightbulb } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";

export default function DashboardPage() {
  const { stats, loading: statsLoading } = useExpenseStats();
  const { t } = useLanguage();
  const [recentExpenses, setRecentExpenses] = useState<Expense[]>([]);
  const [recentLoading, setRecentLoading] = useState(true);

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
    fetchRecent();
  }, []);

  return (
    <div className="flex flex-col">
      <div className="flex-1 p-4 sm:p-6 space-y-6">
        <Card className="col-span-full lg:col-span-1 shadow-sm border-border/60">
          <CardHeader>
            <CardTitle className="text-lg">{t("dashboard.aiCoach")}</CardTitle>
            <CardDescription>{t("dashboard.aiCoachDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="bg-blue-500/10 text-blue-700 dark:text-blue-400 p-4 rounded-xl text-sm border border-blue-500/20 flex gap-3 items-start">
              <Lightbulb className="h-5 w-5 shrink-0 mt-0.5" />
              <p>{t("dashboard.aiCoachMsg")}</p>
            </div>
          </CardContent>
        </Card>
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
