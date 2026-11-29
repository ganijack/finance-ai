import { prisma } from "@/lib/prisma";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { BrainCircuit, MessageSquareCode, Receipt } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AIMonitoring() {
  const [
    aiExpenseCount,
    receiptStatuses,
    activePromptCount,
    recentAiExpenses,
  ] = await Promise.all([
    prisma.expense.count({ where: { source: "AI" } }),
    prisma.receipt.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.aIPrompt.count({ where: { active: true } }),
    prisma.expense.findMany({
      where: { source: { in: ["AI", "RECEIPT"] } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  const processedReceipts =
    receiptStatuses.find((r) => r.status === "PROCESSED")?._count._all ?? 0;
  const failedReceipts =
    receiptStatuses.find((r) => r.status === "FAILED")?._count._all ?? 0;
  const totalReceipts = receiptStatuses.reduce(
    (sum, r) => sum + r._count._all,
    0
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          AI Monitoring
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base mt-1">
          Database-backed records of AI text parsing, OCR receipts, and active
          system prompts.
        </p>
      </div>

      <div className="grid gap-4 sm:gap-6 grid-cols-1 md:grid-cols-3">
        <Card className="border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              AI-Parsed Entries
            </CardTitle>
            <BrainCircuit className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {aiExpenseCount}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Transactions created via natural language input
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Receipt OCR Runs
            </CardTitle>
            <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {totalReceipts}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {processedReceipts} processed, {failedReceipts} failed
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active System Prompts
            </CardTitle>
            <MessageSquareCode className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {activePromptCount}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Configured in Prompt Manager
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base">
            Recent AI &amp; Receipt Transactions
          </CardTitle>
          <CardDescription>
            Latest automated entries stored in PostgreSQL
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentAiExpenses.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground text-center">
              <BrainCircuit className="h-10 w-10 mb-3 opacity-30" />
              <p className="text-sm">
                No AI or receipt-sourced transactions recorded yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {recentAiExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{exp.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {exp.category} •{" "}
                      {new Date(exp.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                      {exp.source}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      {exp.currency} {exp.amount.toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
