import { prisma } from "@/lib/prisma";
import { getDeterministicStatement } from "@/services/ledger";
import {
  getLocalDayBoundary,
  resolveUserTimezone,
  toLocalDateKey,
} from "@/lib/timezone";
import { ai, MODEL_NAME } from "./gemini";
import type {
  CogsPriceHikeAlert,
  DeterministicFinancialStatement,
  ILedgerAndAdvisorService,
  WeeklyAdvisorReport,
} from "@/types/contracts";

const WEEKLY_ADVISOR_SYSTEM_PROMPT = `Kamu adalah FinanceAI Weekly Advisor, penasihat keuangan bisnis untuk pelaku UMKM Indonesia yang mengirim ringkasan mingguan melalui WhatsApp.

ATURAN KETAT:
1. DILARANG menghitung ulang, menjumlahkan ulang, menebak, atau mengubah angka rupiah maupun persentase yang diberikan dalam JSON laporan deterministik. Salin angka persis apa adanya.
2. Gunakan Bahasa Indonesia yang ramah, ringkas, profesional, dan langsung bisa dipahami pemilik usaha di layar HP.
3. DILARANG memakai karakter em-dash. Gunakan tanda hubung biasa (-), koma, atau titik dua.
4. Format teks siap baca di WhatsApp (boleh memakai *tebal* untuk judul/angka penting dan bullet "- ").
5. Struktur wajib:
   - Header singkat (nama usaha jika ada + periode)
   - Ringkasan Kinerja (Penjualan Kotor, Potongan MDR, Penjualan Bersih/Net Bank Payout, HPP/COGS, Biaya Operasional, Laba Bersih & Margin Kotor)
   - Perbandingan Minggu Ini vs Minggu Lalu
   - Sorotan Kenaikan Harga Bahan Baku (COGS) jika ada
   - 2-3 saran praktis yang spesifik dan realistis untuk menjaga arus kas serta margin usaha
6. Panjang maksimal 200 kata agar nyaman dibaca di WhatsApp.`;

function formatIdr(amount: number): string {
  const isNegative = amount < 0;
  const formatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(amount));
  return isNegative ? `-${formatted}` : formatted;
}

function roundPercent(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function calculateProfitChangePercent(
  currentProfit: number,
  previousProfit: number
): number {
  if (previousProfit !== 0) {
    return roundPercent(
      ((currentProfit - previousProfit) / Math.abs(previousProfit)) * 100
    );
  }
  if (currentProfit > 0) return 100;
  if (currentProfit < 0) return -100;
  return 0;
}

async function getRecentCogsAlerts(
  userId: string,
  sinceDate: Date
): Promise<{
  alerts: CogsPriceHikeAlert[];
  warningNotes: { title: string; message: string; createdAt: string }[];
}> {
  const [settings, priceRecords, warningNotifications] = await Promise.all([
    prisma.userSettings.findUnique({
      where: { userId },
      select: { cogsAlertThreshold: true },
    }),
    prisma.rawMaterialPrice.findMany({
      where: {
        userId,
        recordedAt: {
          gte: new Date(sinceDate.getTime() - 23 * 24 * 60 * 60 * 1000),
        },
      },
      orderBy: { recordedAt: "desc" },
      take: 100,
    }),
    prisma.notification.findMany({
      where: {
        userId,
        type: { in: ["WARNING", "ALERT"] },
        createdAt: { gte: sinceDate },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        title: true,
        message: true,
        createdAt: true,
      },
    }),
  ]);

  const threshold = settings?.cogsAlertThreshold ?? 0.05;

  // Group price records by normalized material name (newest first)
  const byMaterial = new Map<string, typeof priceRecords>();
  for (const record of priceRecords) {
    const key = record.normalizedName.toLowerCase();
    const list = byMaterial.get(key) ?? [];
    list.push(record);
    byMaterial.set(key, list);
  }

  const alerts: CogsPriceHikeAlert[] = [];
  for (const [, records] of byMaterial.entries()) {
    if (records.length < 2) continue;

    const latest = records[0];
    const previous = records[1];

    // Only highlight hikes whose latest purchase happened in the recent window
    if (latest.recordedAt < sinceDate) continue;
    if (previous.unitPrice <= 0) continue;

    const changeRatio =
      (latest.unitPrice - previous.unitPrice) / previous.unitPrice;

    if (changeRatio >= threshold) {
      const percentageIncrease = roundPercent(changeRatio * 100);
      alerts.push({
        materialName: latest.displayName,
        normalizedName: latest.normalizedName,
        unit: latest.unit,
        previousUnitPrice: previous.unitPrice,
        currentUnitPrice: latest.unitPrice,
        percentageIncrease,
        supplierName: latest.supplierName ?? undefined,
        alertMessage: `Harga ${latest.displayName} naik ${percentageIncrease}% dari ${formatIdr(previous.unitPrice)}/${latest.unit} menjadi ${formatIdr(latest.unitPrice)}/${latest.unit}.`,
      });
    }
  }

  alerts.sort((a, b) => b.percentageIncrease - a.percentageIncrease);

  const warningNotes = warningNotifications.map((n) => ({
    title: n.title,
    message: n.message,
    createdAt: n.createdAt.toISOString(),
  }));

  return { alerts: alerts.slice(0, 5), warningNotes };
}

function buildDeterministicFallbackMarkdown(params: {
  businessName: string | null;
  statement: DeterministicFinancialStatement;
  previousWeekNetProfit: number;
  profitChangePercent: number;
  recentCogsAlerts: CogsPriceHikeAlert[];
}): string {
  const {
    businessName,
    statement,
    previousWeekNetProfit,
    profitChangePercent,
    recentCogsAlerts,
  } = params;

  const titleLine = businessName
    ? `*Ringkasan Keuangan Mingguan: ${businessName}*`
    : "*Ringkasan Keuangan Mingguan FinanceAI*";

  const trendSign = profitChangePercent > 0 ? "+" : "";
  const trendLabel =
    profitChangePercent > 0
      ? `naik ${trendSign}${profitChangePercent}%`
      : profitChangePercent < 0
      ? `turun ${profitChangePercent}%`
      : "stabil (0%)";

  const lines: string[] = [
    titleLine,
    `Periode: ${statement.periodLabel}`,
    "",
    "*Kinerja Usaha (Angka Final):*",
    `- Penjualan Kotor: ${formatIdr(statement.grossSales)}`,
    `- Potongan MDR: ${formatIdr(statement.totalMdrFees)}`,
    `- Penjualan Bersih (Net Bank Payout): ${formatIdr(statement.netSales)}`,
    `- HPP / Bahan Baku (COGS): ${formatIdr(statement.totalCogs)}`,
    `- Laba Kotor: ${formatIdr(statement.grossProfit)} (Margin ${statement.grossMarginPercent}%)`,
    `- Biaya Operasional: ${formatIdr(statement.operationalExpenses)}`,
    `- *Laba Bersih: ${formatIdr(statement.netProfit)}*`,
    "",
    `*Tren Mingguan:* Laba bersih ${trendLabel} dibanding minggu lalu (${formatIdr(previousWeekNetProfit)}).`,
  ];

  if (recentCogsAlerts.length > 0) {
    lines.push("", "*Peringatan Harga Bahan Baku (COGS):*");
    for (const alert of recentCogsAlerts.slice(0, 3)) {
      lines.push(`- ${alert.alertMessage}`);
    }
  }

  lines.push("", "*Saran Praktis Minggu Depan:*");
  if (statement.grossMarginPercent > 0 && statement.grossMarginPercent < 30) {
    lines.push(
      "- Evaluasi porsi HPP dan harga jual menu utama agar margin kotor tetap di atas 30%."
    );
  } else {
    lines.push(
      "- Pertahankan disiplin pencatatan transaksi usaha dan pisahkan pengeluaran pribadi dari kas bisnis."
    );
  }

  if (recentCogsAlerts.length > 0) {
    lines.push(
      "- Bandingkan penawaran supplier alternatif untuk bahan baku yang mengalami kenaikan harga."
    );
  } else {
    lines.push(
      "- Pantau kategori pengeluaran terbesar secara rutin agar biaya operasional tetap terkendali."
    );
  }

  if (statement.totalMdrFees > 0) {
    lines.push(
      "- Cek kesesuaian net bank payout dengan laporan Laba Rugi di dashboard FinanceAI."
    );
  }

  return lines.join("\n");
}

/**
 * Computes deterministic 7-day vs previous 7-day business financial metrics,
 * fetches recent COGS alerts, and asks Gemini AI to narrate the final numbers
 * without recalculating anything.
 */
export async function generateWeeklyAdvisorReport(
  userId: string
): Promise<WeeklyAdvisorReport> {
  const userRecord = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      businessName: true,
      name: true,
      settings: { select: { timezone: true } },
    },
  });

  const userTimezone = resolveUserTimezone(userRecord?.settings?.timezone);
  const now = new Date();
  const todayKey = toLocalDateKey(now, userTimezone);
  const sixDaysAgoKey = toLocalDateKey(
    new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
    userTimezone
  );
  const thirteenDaysAgoKey = toLocalDateKey(
    new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000),
    userTimezone
  );

  const currentEnd = getLocalDayBoundary(todayKey, "end", userTimezone) ?? now;
  const currentStart =
    getLocalDayBoundary(sixDaysAgoKey, "start", userTimezone) ??
    new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  const previousEnd = new Date(currentStart.getTime() - 1);
  const previousStart =
    getLocalDayBoundary(thirteenDaysAgoKey, "start", userTimezone) ??
    new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);

  const [statement, previousStatement, cogsData] = await Promise.all([
    getDeterministicStatement({
      userId,
      startDate: currentStart,
      endDate: currentEnd,
      entityType: "BUSINESS",
      timezone: userTimezone,
    }),
    getDeterministicStatement({
      userId,
      startDate: previousStart,
      endDate: previousEnd,
      entityType: "BUSINESS",
      timezone: userTimezone,
    }),
    getRecentCogsAlerts(userId, currentStart),
  ]);

  const previousWeekNetProfit = previousStatement.netProfit;
  const profitChangePercent = calculateProfitChangePercent(
    statement.netProfit,
    previousWeekNetProfit
  );

  const fallbackMarkdown = buildDeterministicFallbackMarkdown({
    businessName: userRecord?.businessName ?? null,
    statement,
    previousWeekNetProfit,
    profitChangePercent,
    recentCogsAlerts: cogsData.alerts,
  });

  if (!process.env.GEMINI_API_KEY) {
    return {
      statement,
      previousWeekNetProfit,
      profitChangePercent,
      recentCogsAlerts: cogsData.alerts,
      aiSummaryMarkdown: fallbackMarkdown,
    };
  }

  const deterministicPayload = {
    businessName: userRecord?.businessName || userRecord?.name || "Usaha UMKM",
    periodLabel: statement.periodLabel,
    transactionCount: statement.transactionCount,
    formattedNumbers: {
      grossSales: formatIdr(statement.grossSales),
      otherIncome: formatIdr(statement.otherIncome),
      totalIncome: formatIdr(statement.totalIncome),
      totalMdrFees: formatIdr(statement.totalMdrFees),
      netSalesAfterMdr: formatIdr(statement.netSales),
      totalCogs: formatIdr(statement.totalCogs),
      grossProfit: formatIdr(statement.grossProfit),
      grossMarginPercent: `${statement.grossMarginPercent}%`,
      operationalExpenses: formatIdr(statement.operationalExpenses),
      netProfit: formatIdr(statement.netProfit),
      previousWeekNetProfit: formatIdr(previousWeekNetProfit),
      profitChangePercent: `${profitChangePercent > 0 ? "+" : ""}${profitChangePercent}%`,
    },
    topExpenseCategories: statement.topExpenseCategories
      .slice(0, 3)
      .map((item) => ({
        category: item.category,
        total: formatIdr(item.total),
        percentage: `${item.percentage}%`,
      })),
    recentCogsAlerts: cogsData.alerts.map((a) => a.alertMessage),
    recentWarningNotifications: cogsData.warningNotes.map(
      (n) => `${n.title}: ${n.message}`
    ),
  };

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        `Susun ringkasan keuangan mingguan siap kirim ke WhatsApp berdasarkan angka final deterministik berikut. Jangan ubah atau hitung ulang angka apa pun:\n\n${JSON.stringify(deterministicPayload, null, 2)}`,
      ],
      config: {
        systemInstruction: WEEKLY_ADVISOR_SYSTEM_PROMPT,
        temperature: 0.3,
      },
    });

    const rawText = response.text?.trim();
    const sanitizedText = rawText
      ? rawText.replace(/\u2014/g, " - ").trim()
      : fallbackMarkdown;

    return {
      statement,
      previousWeekNetProfit,
      profitChangePercent,
      recentCogsAlerts: cogsData.alerts,
      aiSummaryMarkdown: sanitizedText || fallbackMarkdown,
    };
  } catch (error) {
    console.error("Weekly advisor Gemini error, using deterministic fallback:", error);
    return {
      statement,
      previousWeekNetProfit,
      profitChangePercent,
      recentCogsAlerts: cogsData.alerts,
      aiSummaryMarkdown: fallbackMarkdown,
    };
  }
}

/**
 * Shared contract service exported for WhatsApp bot integration (Person 2)
 * and internal API routes.
 */
export const ledgerAndAdvisorService: ILedgerAndAdvisorService = {
  getDeterministicStatement,
  generateWeeklyAdvisorReport,
};
