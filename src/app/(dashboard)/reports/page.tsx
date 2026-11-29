"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  Download,
  FileSpreadsheet,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  Send,
  TrendingDown,
  TrendingUp,
  User,
  Wallet,
} from "lucide-react";
import type {
  DeterministicFinancialStatement,
  EntityType,
  WeeklyAdvisorReport,
} from "@/types/contracts";
import type {
  CashFlowSummary,
  DailyCashFlowEntry,
  LedgerTransactionRow,
} from "@/services/ledger";

type PeriodPreset = "week" | "month" | "quarter" | "custom";
type EntityFilter = EntityType | "ALL";
type ReportTab = "income" | "cashflow";

interface ReportsApiResponse {
  statement: DeterministicFinancialStatement;
  cashFlowSummary: CashFlowSummary;
  dailyCashFlow: DailyCashFlowEntry[];
  transactions: LedgerTransactionRow[];
  merchant: {
    businessName: string | null;
    ownerName: string | null;
    email: string | null;
    whatsappPhone: string | null;
  };
  generatedAt: string;
}

function toInputDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPresetRange(preset: Exclude<PeriodPreset, "custom">): {
  startDate: string;
  endDate: string;
} {
  const now = new Date();
  const endDate = toInputDate(now);

  if (preset === "week") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    return { startDate: toInputDate(start), endDate };
  }

  if (preset === "quarter") {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const start = new Date(now.getFullYear(), quarterStartMonth, 1);
    return { startDate: toInputDate(start), endDate };
  }

  // Default: current month
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return { startDate: toInputDate(start), endDate };
}

function formatRp(amount: number, showSign = false): string {
  const isNegative = amount < 0;
  const formatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(amount));

  if (isNegative) return `-${formatted}`;
  if (showSign && amount > 0) return `+${formatted}`;
  return formatted;
}

function formatShortDate(dateKey: string): string {
  const parsed = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

function entityLabel(entity: EntityFilter): string {
  if (entity === "BUSINESS") return "Usaha / Bisnis";
  if (entity === "PERSONAL") return "Pribadi";
  return "Semua Entitas (Gabungan)";
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = value == null ? "" : String(value);
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export default function ReportsPage() {
  const initialRange = useMemo(() => getPresetRange("month"), []);
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("month");
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [entityType, setEntityType] = useState<EntityFilter>("BUSINESS");
  const [activeTab, setActiveTab] = useState<ReportTab>("income");

  const [data, setData] = useState<ReportsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sendingAdvisor, setSendingAdvisor] = useState(false);
  const [advisorPreview, setAdvisorPreview] = useState<{
    report: WeeklyAdvisorReport;
    whatsappSent: boolean;
    sentTo?: string;
    note?: string;
  } | null>(null);

  const fetchReport = useCallback(async () => {
    if (!startDate || !endDate) return;
    if (startDate > endDate) {
      setError("Tanggal mulai tidak boleh lebih besar dari tanggal akhir.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        startDate,
        endDate,
        entityType,
      });
      const res = await fetch(`/api/reports?${params.toString()}`);
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Gagal memuat laporan keuangan.");
      }
      setData(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal memuat laporan keuangan.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, entityType]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handlePresetChange = (preset: PeriodPreset) => {
    setPeriodPreset(preset);
    if (preset !== "custom") {
      const range = getPresetRange(preset);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const handleExportCsv = () => {
    if (!data) {
      toast.error("Data laporan belum tersedia untuk diekspor.");
      return;
    }

    const { statement, cashFlowSummary, dailyCashFlow, transactions, merchant } =
      data;

    const rows: (string | number)[][] = [
      ["LAPORAN KEUANGAN UMKM FINANCEAI"],
      ["Nama Usaha", merchant.businessName || merchant.ownerName || "-"],
      ["Entitas", entityLabel(statement.entityType)],
      ["Periode", statement.periodLabel],
      ["Tanggal Ekspor", new Date().toLocaleString("id-ID")],
      [],
      ["LAPORAN LABA RUGI (INCOME STATEMENT)", "Nominal (IDR)"],
      ["Penjualan Kotor (Gross Sales)", statement.grossSales],
      ["(-) Potongan Biaya MDR Payment Gateway", -statement.totalMdrFees],
      ["Penjualan Bersih (Net Bank Payout)", statement.netSales],
      ["Pendapatan Lain-lain", statement.otherIncome],
      ["Total Pendapatan", statement.totalIncome],
      ["(-) HPP / Bahan Baku (COGS)", -statement.totalCogs],
      ["Laba Kotor (Gross Profit)", statement.grossProfit],
      ["Margin Kotor (%)", `${statement.grossMarginPercent}%`],
      ["(-) Biaya Operasional & Lainnya", -statement.operationalExpenses],
      ["LABA BERSIH (NET PROFIT)", statement.netProfit],
      [],
      ["RINGKASAN ARUS KAS (CASH FLOW)", "Nominal (IDR)"],
      ["Kas Masuk Penjualan", cashFlowSummary.salesInflow],
      ["Kas Masuk Lainnya", cashFlowSummary.otherInflow],
      ["Total Kas Masuk", cashFlowSummary.totalInflows],
      ["Kas Keluar MDR", -cashFlowSummary.mdrOutflows],
      ["Kas Keluar Bahan Baku (COGS)", -cashFlowSummary.cogsOutflows],
      ["Kas Keluar Operasional", -cashFlowSummary.operationalOutflows],
      ["Total Kas Keluar", -cashFlowSummary.totalOutflows],
      ["ARUS KAS BERSIH (NET CASH FLOW)", cashFlowSummary.netCashFlow],
      [],
      [
        "ARUS KAS HARIAN",
        "Kas Masuk",
        "Potongan MDR",
        "HPP / COGS",
        "Operasional",
        "Total Kas Keluar",
        "Arus Kas Bersih",
        "Saldo Berjalan",
      ],
      ...dailyCashFlow.map((item) => [
        item.date,
        item.inflow,
        item.mdrFees,
        item.cogs,
        item.operational,
        item.outflow,
        item.netCashFlow,
        item.runningBalance,
      ]),
      [],
      [
        "BUKU BESAR TRANSAKSI",
        "Tanggal",
        "Judul",
        "Tipe",
        "Entitas",
        "Kelompok Akuntansi",
        "Kategori",
        "Sumber",
        "Nominal (IDR)",
      ],
      ...transactions.map((tx) => [
        tx.id,
        tx.date.slice(0, 10),
        tx.title,
        tx.type,
        tx.entityType,
        tx.accountingGroup,
        tx.category,
        tx.source,
        tx.amount,
      ]),
    ];

    const csvString =
      "\uFEFF" +
      rows.map((row) => row.map(escapeCsvCell).join(",")).join("\n");

    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `FinanceAI-Laporan-${entityType.toLowerCase()}-${startDate}_${endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success("Laporan CSV berhasil diunduh.");
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleSendWeeklyAdvisor = async () => {
    setSendingAdvisor(true);
    try {
      const res = await fetch("/api/cron/weekly-advisor", {
        method: "POST",
      });
      const payload = await res.json();

      if (payload.report) {
        setAdvisorPreview({
          report: payload.report,
          whatsappSent: Boolean(payload.whatsappSent),
          sentTo: payload.sentTo,
          note: payload.message || payload.error,
        });
      }

      if (!res.ok) {
        toast.error(
          payload.error || "Gagal mengirim ringkasan mingguan ke WhatsApp."
        );
        return;
      }

      if (payload.whatsappSent) {
        toast.success(
          payload.message || "Ringkasan mingguan berhasil dikirim ke WhatsApp."
        );
      } else {
        toast.warning(
          payload.message ||
            "Ringkasan dibuat, namun pengiriman WhatsApp belum terkirim."
        );
      }
    } catch {
      toast.error("Terjadi kesalahan saat menghubungi Weekly Advisor.");
    } finally {
      setSendingAdvisor(false);
    }
  };

  const statement = data?.statement;
  const cashFlowSummary = data?.cashFlowSummary;
  const dailyCashFlow = data?.dailyCashFlow ?? [];
  const merchant = data?.merchant;

  return (
    <div className="flex flex-col">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 14mm;
          }
          body {
            background: #ffffff !important;
            color: #111827 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          main {
            padding-left: 0 !important;
          }
          .report-print-card {
            box-shadow: none !important;
            border: 1px solid #d1d5db !important;
            background: #ffffff !important;
            break-inside: avoid;
          }
        }
      `}</style>

      <div className="flex-1 p-4 sm:p-6 space-y-6 max-w-6xl w-full mx-auto">
        {/* Print-only formal bankable letterhead */}
        <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-600 font-semibold">
                Laporan Keuangan Resmi UMKM (Bankable Statement)
              </p>
              <h1 className="text-2xl font-bold text-slate-900 mt-1">
                {merchant?.businessName ||
                  merchant?.ownerName ||
                  "Usaha UMKM FinanceAI"}
              </h1>
              <p className="text-sm text-slate-700 mt-1">
                Entitas: {entityLabel(entityType)} | Periode:{" "}
                {statement?.periodLabel || `${startDate} - ${endDate}`}
              </p>
            </div>
            <div className="text-right text-xs text-slate-600">
              <p className="font-semibold text-slate-900">FinanceAI Ledger</p>
              <p>Dicetak: {new Date().toLocaleDateString("id-ID")}</p>
              <p>Kalkulasi: 100% Deterministik</p>
            </div>
          </div>
        </div>

        {/* Screen Header & Action Bar */}
        <div className="flex flex-col gap-4 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <FileSpreadsheet className="h-6 w-6 text-blue-600 dark:text-blue-400 shrink-0" />
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Laporan Keuangan UMKM
                </h1>
                <Badge
                  variant="secondary"
                  className="text-xs font-medium bg-blue-600/10 text-blue-700 dark:text-blue-300 border-blue-600/20"
                >
                  Bankable &amp; Deterministik
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Laporan Laba Rugi dan Arus Kas terpisah antara usaha dan pribadi, siap ekspor CSV atau cetak PDF untuk pengajuan KUR/bank.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={loading || !data}
                className="h-9 gap-2"
              >
                <Download className="h-4 w-4" />
                <span>Export CSV</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handlePrintPdf}
                disabled={loading || !data}
                className="h-9 gap-2 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Printer className="h-4 w-4" />
                <span>Cetak / PDF</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSendWeeklyAdvisor}
                disabled={sendingAdvisor}
                className="h-9 gap-2 border-emerald-600/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
              >
                {sendingAdvisor ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="truncate">
                  {sendingAdvisor
                    ? "Mengirim..."
                    : "Kirim Ringkasan Mingguan ke WA"}
                </span>
              </Button>
            </div>
          </div>

          {/* Filters Card */}
          <Card className="border-border/60 rounded-2xl shadow-xs">
            <CardContent className="p-4 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                {/* Entity Isolation Toggle */}
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Pemisahan Entitas
                  </p>
                  <div
                    role="group"
                    aria-label="Filter entitas laporan"
                    className="inline-flex flex-wrap gap-1 p-1 bg-muted/60 rounded-xl w-full sm:w-auto"
                  >
                    {(
                      [
                        { id: "BUSINESS", label: "Usaha / Bisnis", icon: Building2 },
                        { id: "PERSONAL", label: "Pribadi", icon: User },
                        { id: "ALL", label: "Semua", icon: Layers },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const active = entityType === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setEntityType(item.id)}
                          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all active:scale-[0.97] min-h-9 ${
                            active
                              ? "bg-blue-600 text-white shadow-xs"
                              : "text-muted-foreground hover:text-foreground hover:bg-background/60"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Period Presets */}
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Periode Laporan
                  </p>
                  <div
                    role="group"
                    aria-label="Filter periode laporan"
                    className="inline-flex flex-wrap gap-1 p-1 bg-muted/60 rounded-xl w-full sm:w-auto"
                  >
                    {(
                      [
                        { id: "week", label: "Minggu Ini" },
                        { id: "month", label: "Bulan Ini" },
                        { id: "quarter", label: "Kuartal Ini" },
                        { id: "custom", label: "Custom" },
                      ] as const
                    ).map((preset) => {
                      const active = periodPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handlePresetChange(preset.id)}
                          className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all active:scale-[0.97] min-h-9 ${
                            active
                              ? "bg-background text-foreground shadow-xs border border-border/60"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Custom Date Inputs */}
              {periodPreset === "custom" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60">
                  <div className="space-y-1">
                    <label
                      htmlFor="report-start-date"
                      className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Tanggal Mulai
                    </label>
                    <Input
                      id="report-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="text-base md:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="report-end-date"
                      className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Tanggal Akhir
                    </label>
                    <Input
                      id="report-end-date"
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="text-base md:text-sm"
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Weekly Advisor Preview Banner (shown after clicking send button) */}
        {advisorPreview && (
          <Card className="border-emerald-500/30 bg-emerald-500/5 rounded-2xl print:hidden">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Send className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    Ringkasan Mingguan Weekly Advisor
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    {advisorPreview.note}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAdvisorPreview(null)}
                  className="h-8 px-2 text-xs"
                >
                  Tutup
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <pre className="whitespace-pre-wrap font-sans text-sm bg-background border border-border/60 rounded-xl p-4 leading-relaxed text-foreground">
                {advisorPreview.report.aiSummaryMarkdown}
              </pre>
              {!advisorPreview.whatsappSent && (
                <p className="text-xs text-muted-foreground">
                  Belum mengatur nomor WhatsApp?{" "}
                  <Link
                    href="/wa-commerce/edit"
                    className="text-blue-600 dark:text-blue-400 font-medium underline"
                  >
                    Buka Pengaturan Bisnis
                  </Link>
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Loading State */}
        {loading && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[...Array(4)].map((_, idx) => (
                <Skeleton key={idx} className="h-28 w-full rounded-2xl" />
              ))}
            </div>
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <Card className="border-rose-500/30 bg-rose-500/5 rounded-2xl">
            <CardContent className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-sm text-foreground">
                    Gagal memuat laporan keuangan
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchReport}
                className="h-9 gap-2 shrink-0"
              >
                <RefreshCw className="h-4 w-4" />
                Coba Lagi
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Loaded Report Content */}
        {!loading && !error && statement && cashFlowSummary && (
          <>
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <Card className="rounded-2xl border-border/60 shadow-xs report-print-card">
                <CardContent className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Penjualan Bersih (Net Payout)
                    </span>
                    <div className="p-2 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 print:hidden">
                      <Wallet className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatRp(statement.netSales)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                    Kotor {formatRp(statement.grossSales)} - MDR{" "}
                    {formatRp(statement.totalMdrFees)}
                  </p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-border/60 shadow-xs report-print-card">
                <CardContent className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Laba Kotor (Gross Profit)
                    </span>
                    <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 print:hidden">
                      <TrendingUp className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatRp(statement.grossProfit)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                    Margin Kotor {statement.grossMarginPercent}% | HPP{" "}
                    {formatRp(statement.totalCogs)}
                  </p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-border/60 shadow-xs report-print-card">
                <CardContent className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Biaya Operasional
                    </span>
                    <div className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 print:hidden">
                      <TrendingDown className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
                    {formatRp(statement.operationalExpenses)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                    {statement.transactionCount} transaksi pada periode ini
                  </p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-border/60 shadow-xs report-print-card">
                <CardContent className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Laba Bersih (Net Profit)
                    </span>
                    <div
                      className={`p-2 rounded-lg print:hidden ${
                        statement.netProfit >= 0
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {statement.netProfit >= 0 ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : (
                        <ArrowDownLeft className="h-4 w-4" />
                      )}
                    </div>
                  </div>
                  <p
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      statement.netProfit >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {formatRp(statement.netProfit)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {entityLabel(statement.entityType)} ({statement.periodLabel})
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Empty state hint if 0 transactions */}
            {statement.transactionCount === 0 && (
              <Card className="border-dashed border-border rounded-2xl print:hidden">
                <CardContent className="p-8 text-center space-y-2">
                  <FileSpreadsheet className="h-10 w-10 mx-auto text-muted-foreground/40" />
                  <p className="font-semibold text-sm text-foreground">
                    Belum ada transaksi untuk filter ini
                  </p>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Tidak ditemukan catatan transaksi pada entitas{" "}
                    {entityLabel(statement.entityType)} selama periode{" "}
                    {statement.periodLabel}. Coba ubah periode atau catat transaksi baru.
                  </p>
                  <div className="pt-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href="/expenses">Catat Transaksi</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Tab Switcher (hidden on print so both statements can print cleanly) */}
            <div
              role="tablist"
              aria-label="Jenis laporan keuangan"
              className="flex flex-wrap gap-1 p-1 bg-muted/60 rounded-xl w-full sm:w-fit print:hidden"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "income"}
                onClick={() => setActiveTab("income")}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all active:scale-[0.97] min-h-9 ${
                  activeTab === "income"
                    ? "bg-background text-foreground shadow-xs border border-border/60"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Laporan Laba Rugi (Income Statement)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "cashflow"}
                onClick={() => setActiveTab("cashflow")}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all active:scale-[0.97] min-h-9 ${
                  activeTab === "cashflow"
                    ? "bg-background text-foreground shadow-xs border border-border/60"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Laporan Arus Kas (Cash Flow)
              </button>
            </div>

            {/* =================== TAB 1: INCOME STATEMENT =================== */}
            <div
              className={
                activeTab === "income" ? "space-y-6 block" : "hidden print:block space-y-6"
              }
            >
              <Card className="rounded-2xl border-border/60 shadow-xs report-print-card">
                <CardHeader className="pb-3 border-b border-border/60">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg">
                        Laporan Laba Rugi (Income Statement)
                      </CardTitle>
                      <CardDescription>
                        {merchant?.businessName || "Unit Usaha"} |{" "}
                        {entityLabel(statement.entityType)} | Periode{" "}
                        {statement.periodLabel}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="w-fit text-xs tabular-nums">
                      Margin Kotor: {statement.grossMarginPercent}%
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="divide-y divide-border/60 text-sm">
                    {/* Section: Pendapatan */}
                    <div className="px-4 sm:px-6 py-2.5 bg-muted/30 font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                      Pendapatan Usaha
                    </div>

                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span className="text-foreground">
                        Penjualan Kotor (Gross Sales)
                      </span>
                      <span className="font-medium tabular-nums shrink-0">
                        {formatRp(statement.grossSales)}
                      </span>
                    </div>

                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span className="text-muted-foreground pl-2 sm:pl-4">
                        (-) Biaya MDR Payment Gateway
                      </span>
                      <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        ({formatRp(statement.totalMdrFees)})
                      </span>
                    </div>

                    <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 bg-blue-600/5">
                      <div>
                        <span className="font-semibold text-foreground">
                          Penjualan Bersih (Net Bank Payout)
                        </span>
                        <p className="text-xs text-muted-foreground">
                          Sesuai dana bersih masuk rekening bank setelah potongan MDR
                        </p>
                      </div>
                      <span className="font-bold tabular-nums text-blue-700 dark:text-blue-400 shrink-0">
                        {formatRp(statement.netSales)}
                      </span>
                    </div>

                    {statement.otherIncome > 0 && (
                      <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                        <span className="text-foreground">
                          (+) Pendapatan Lain-lain (Other Income)
                        </span>
                        <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                          {formatRp(statement.otherIncome)}
                        </span>
                      </div>
                    )}

                    {/* Section: COGS */}
                    <div className="px-4 sm:px-6 py-2.5 bg-muted/30 font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                      Harga Pokok Penjualan (HPP / COGS)
                    </div>

                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span className="text-muted-foreground pl-2 sm:pl-4">
                        (-) Pembelian Bahan Baku &amp; HPP (COGS)
                      </span>
                      <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        ({formatRp(statement.totalCogs)})
                      </span>
                    </div>

                    <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 bg-muted/20">
                      <span className="font-semibold text-foreground">
                        Laba Kotor (Gross Profit)
                      </span>
                      <span className="font-bold tabular-nums text-foreground shrink-0">
                        {formatRp(statement.grossProfit)}
                      </span>
                    </div>

                    {/* Section: Operational Expenses */}
                    <div className="px-4 sm:px-6 py-2.5 bg-muted/30 font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                      Beban Operasional
                    </div>

                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span className="text-muted-foreground pl-2 sm:pl-4">
                        (-) Biaya Operasional &amp; Pengeluaran Lainnya
                      </span>
                      <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        ({formatRp(statement.operationalExpenses)})
                      </span>
                    </div>

                    {/* Final Bottom Line: Net Profit */}
                    <div
                      className={`px-4 sm:px-6 py-4 flex items-center justify-between gap-4 ${
                        statement.netProfit >= 0
                          ? "bg-emerald-500/10"
                          : "bg-rose-500/10"
                      }`}
                    >
                      <div>
                        <span className="text-base font-bold text-foreground">
                          LABA BERSIH (NET PROFIT)
                        </span>
                        <p className="text-xs text-muted-foreground">
                          Total Pendapatan - Biaya MDR - HPP (COGS) - Biaya Operasional
                        </p>
                      </div>
                      <span
                        className={`text-lg sm:text-xl font-bold tabular-nums shrink-0 ${
                          statement.netProfit >= 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400"
                        }`}
                      >
                        {formatRp(statement.netProfit)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Top Expense Categories Breakdown */}
              <Card className="rounded-2xl border-border/60 shadow-xs report-print-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Komposisi Pengeluaran Terbesar
                  </CardTitle>
                  <CardDescription>
                    Distribusi biaya berdasarkan kategori pada periode terpilih
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {statement.topExpenseCategories.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">
                      Belum ada pengeluaran tercatat pada periode ini.
                    </p>
                  ) : (
                    <div className="space-y-3.5">
                      {statement.topExpenseCategories.slice(0, 8).map((cat) => (
                        <div key={cat.category} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-medium truncate">
                              {cat.category}
                            </span>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="text-xs text-muted-foreground">
                                {cat.percentage}%
                              </span>
                              <span className="font-semibold">
                                {formatRp(cat.total)}
                              </span>
                            </div>
                          </div>
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-blue-600 dark:bg-blue-400"
                              style={{
                                width: `${Math.min(100, Math.max(2, cat.percentage))}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* =================== TAB 2: CASH FLOW REPORT =================== */}
            <div
              className={
                activeTab === "cashflow"
                  ? "space-y-6 block"
                  : "hidden print:block space-y-6 print:mt-6"
              }
            >
              <Card className="rounded-2xl border-border/60 shadow-xs report-print-card">
                <CardHeader className="pb-3 border-b border-border/60">
                  <CardTitle className="text-lg">
                    Laporan Arus Kas (Cash Flow Report)
                  </CardTitle>
                  <CardDescription>
                    Rekapitulasi kas masuk dan kas keluar periode{" "}
                    {statement.periodLabel}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="divide-y divide-border/60 text-sm">
                    <div className="px-4 sm:px-6 py-2.5 bg-muted/30 font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                      Arus Kas Masuk (Cash Inflows)
                    </div>
                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span>Penerimaan Penjualan (Gross Sales)</span>
                      <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatRp(cashFlowSummary.salesInflow)}
                      </span>
                    </div>
                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span>Penerimaan Lain-lain</span>
                      <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatRp(cashFlowSummary.otherInflow)}
                      </span>
                    </div>
                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4 bg-muted/20 font-semibold">
                      <span>Total Kas Masuk</span>
                      <span className="tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                        {formatRp(cashFlowSummary.totalInflows)}
                      </span>
                    </div>

                    <div className="px-4 sm:px-6 py-2.5 bg-muted/30 font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                      Arus Kas Keluar (Cash Outflows)
                    </div>
                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span>Potongan Biaya MDR Payment Gateway</span>
                      <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        ({formatRp(cashFlowSummary.mdrOutflows)})
                      </span>
                    </div>
                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span>Pembelian Bahan Baku / HPP (COGS)</span>
                      <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        ({formatRp(cashFlowSummary.cogsOutflows)})
                      </span>
                    </div>
                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                      <span>Pengeluaran Operasional &amp; Lainnya</span>
                      <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        ({formatRp(cashFlowSummary.operationalOutflows)})
                      </span>
                    </div>
                    <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4 bg-muted/20 font-semibold">
                      <span>Total Kas Keluar</span>
                      <span className="tabular-nums text-rose-700 dark:text-rose-400 shrink-0">
                        ({formatRp(cashFlowSummary.totalOutflows)})
                      </span>
                    </div>

                    <div
                      className={`px-4 sm:px-6 py-4 flex items-center justify-between gap-4 ${
                        cashFlowSummary.netCashFlow >= 0
                          ? "bg-emerald-500/10"
                          : "bg-rose-500/10"
                      }`}
                    >
                      <span className="text-base font-bold text-foreground">
                        ARUS KAS BERSIH (NET CASH FLOW)
                      </span>
                      <span
                        className={`text-lg sm:text-xl font-bold tabular-nums shrink-0 ${
                          cashFlowSummary.netCashFlow >= 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400"
                        }`}
                      >
                        {formatRp(cashFlowSummary.netCashFlow, true)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Daily Cash Flow Ledger */}
              <Card className="rounded-2xl border-border/60 shadow-xs report-print-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Mutasi Arus Kas Harian
                  </CardTitle>
                  <CardDescription>
                    Detail kas masuk, potongan MDR, HPP, operasional, dan saldo berjalan per hari
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {dailyCashFlow.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">
                      Belum ada mutasi arus kas harian pada periode ini.
                    </p>
                  ) : (
                    <>
                      {/* Mobile Cards (< md) */}
                      <div className="md:hidden divide-y divide-border/60 rounded-xl border border-border/60 print:hidden">
                        {dailyCashFlow.map((entry) => (
                          <div key={entry.date} className="p-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                {formatShortDate(entry.date)}
                              </span>
                              <span
                                className={`text-xs font-bold tabular-nums ${
                                  entry.netCashFlow >= 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                }`}
                              >
                                {formatRp(entry.netCashFlow, true)}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                              <div>
                                <span className="text-muted-foreground block">
                                  Kas Masuk
                                </span>
                                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                  {formatRp(entry.inflow)}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-muted-foreground block">
                                  Kas Keluar
                                </span>
                                <span className="font-medium text-rose-600 dark:text-rose-400">
                                  {formatRp(entry.outflow)}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/40 tabular-nums">
                              <span>
                                MDR {formatRp(entry.mdrFees)} | HPP{" "}
                                {formatRp(entry.cogs)}
                              </span>
                              <span className="font-medium text-foreground">
                                Saldo: {formatRp(entry.runningBalance)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table (>= md & Print) */}
                      <div className="hidden md:block print:block rounded-xl border border-border/60 overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-muted/30">
                              <TableHead className="font-semibold">Tanggal</TableHead>
                              <TableHead className="font-semibold text-right">
                                Kas Masuk
                              </TableHead>
                              <TableHead className="font-semibold text-right">
                                MDR
                              </TableHead>
                              <TableHead className="font-semibold text-right">
                                HPP / COGS
                              </TableHead>
                              <TableHead className="font-semibold text-right">
                                Operasional
                              </TableHead>
                              <TableHead className="font-semibold text-right">
                                Arus Bersih
                              </TableHead>
                              <TableHead className="font-semibold text-right">
                                Saldo Berjalan
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dailyCashFlow.map((entry) => (
                              <TableRow key={entry.date}>
                                <TableCell className="text-xs font-medium whitespace-nowrap">
                                  {formatShortDate(entry.date)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                                  {formatRp(entry.inflow)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-muted-foreground">
                                  {formatRp(entry.mdrFees)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-muted-foreground">
                                  {formatRp(entry.cogs)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-muted-foreground">
                                  {formatRp(entry.operational)}
                                </TableCell>
                                <TableCell
                                  className={`text-right tabular-nums font-semibold ${
                                    entry.netCashFlow >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {formatRp(entry.netCashFlow, true)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums font-semibold">
                                  {formatRp(entry.runningBalance)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Print-only formal signature footer */}
            <div className="hidden print:grid grid-cols-2 gap-12 pt-10 mt-8 border-t border-slate-300 text-xs text-slate-700">
              <div>
                <p>Catatan Validasi:</p>
                <p className="mt-1 leading-relaxed">
                  Dokumen ini dihasilkan secara otomatis dan deterministik dari buku besar transaksi FinanceAI untuk keperluan evaluasi usaha dan pengajuan pembiayaan UMKM.
                </p>
              </div>
              <div className="text-center">
                <p>Disetujui Oleh,</p>
                <div className="h-16" />
                <p className="font-semibold text-slate-900 border-t border-slate-400 pt-1">
                  {merchant?.ownerName || merchant?.businessName || "Pemilik Usaha"}
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
