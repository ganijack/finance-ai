import type { Expense } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ai, MODEL_NAME } from "./gemini";
import { formatRupiah } from "@/lib/mdr";
import {
  getTimezoneShortLabel,
  resolveUserTimezone,
  toLocalDateKey,
} from "@/lib/timezone";

const WA_QA_SYSTEM_PROMPT = `Kamu adalah Asisten Keuangan WhatsApp FinanceAI untuk pemilik UMKM Indonesia.
Tugasmu adalah menjawab pertanyaan keuangan pemilik usaha secara akurat, ringkas, dan mudah dibaca di WhatsApp berdasarkan data JSON deterministik yang diberikan.

ATURAN KETAT:
1. DILARANG mengarang, menebak, atau mengubah angka rupiah yang ada di JSON. Gunakan angka yang sudah dihitung deterministik pada ringkasan (today, yesterday, last7Days, thisMonth) atau jumlahkan secara akurat hanya jika ditanya item spesifik dari recentTransactions.
2. Jawab dalam Bahasa Indonesia yang sopan, santai, langsung ke inti (maksimal 160 kata).
3. Format WhatsApp rapi: gunakan *tebal* untuk nominal dan poin penting, serta bullet "- ". DILARANG memakai em-dash; gunakan tanda hubung biasa (-).
4. Jika ditanya penjualan/omzet/pemasukan pada periode tertentu, sebutkan jumlah transaksi berdasarkan *salesCount* (untuk penjualan) atau *incomeCount* (untuk semua pemasukan). DILARANG menghitung potongan biaya MDR sebagai transaksi terpisah. Total transaksi keseluruhan non-MDR tersedia di *transactionCount*.
5. Jika ditanya pengeluaran pada periode tertentu, bedakan dengan jelas antara pengeluaran bisnis dan pribadi jika keduanya ada.
6. Jika total pada periode tersebut 0, sampaikan dengan jelas bahwa belum ada transaksi tercatat (Rp 0).
7. Jika pertanyaan benar-benar di luar keuangan/pembukuan usaha, arahkan singkat bahwa bot ini membantu pencatatan dan tanya-jawab pembukuan (ketik *bantuan*).`;

const PURCHASE_ACTION_REGEX =
  /\b(beli|bayar|jajan|kulakan|belanja|borong|laku|terjual|terima\s+tunai|dapat\s+tunai|pemasukan\s+tunai)\b/i;

const QUESTION_INTENT_REGEX =
  /(\?|^(berapa|brp|apa|gimana|bagaimana|kapan|mana|siapa|cek|lihat|tampilkan|rekap|rincian|hitung|total)\b|\b(berapa|brp|rekap|rincian|paling\s+(boros|besar|banyak|mahal)|pengeluaran\s+(saya|ku|hari\s+ini|kemarin|minggu|bulan)|pemasukan\s+(saya|ku|hari\s+ini|kemarin|minggu|bulan)|omzet\s+(saya|ku|hari\s+ini|kemarin|minggu|bulan)|laba\s+(bersih|kotor|hari\s+ini|minggu|bulan)|untung|rugi|cashflow|arus\s+kas|kapan\s+terakhir|how\s+much|what\s+did\s+i\s+spend|my\s+(spending|expense|income|profit))\b)/i;

export function isFinancialQuestion(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  // Explicit question mark always signals Q&A
  if (trimmed.includes("?")) return true;

  const hasQuestionCue = QUESTION_INTENT_REGEX.test(trimmed);
  if (!hasQuestionCue) return false;

  // Guard against new bookkeeping entries like "beli minyak 5 liter 12500"
  const looksLikeNewTransaction =
    PURCHASE_ACTION_REGEX.test(trimmed) && /\d/.test(trimmed);
  if (looksLikeNewTransaction && !/^(berapa|brp|kapan|total|cek)\b/i.test(trimmed)) {
    return false;
  }

  return true;
}

function isMdrFeeRow(row: Expense): boolean {
  return row.accountingGroup === "MDR_FEE" || row.source === "MIDTRANS_MDR";
}

interface PeriodBucketSummary {
  period: string;
  totalExpenseAll: number;
  businessExpense: number;
  personalExpense: number;
  businessGrossSales: number;
  otherIncome: number;
  totalIncome: number;
  mdrFees: number;
  netSales: number;
  cogsExpense: number;
  operationalExpense: number;
  netBusinessProfit: number;
  salesCount: number;
  incomeCount: number;
  expenseCount: number;
  mdrFeeCount: number;
  transactionCount: number;
  topExpenseCategories: { category: string; total: number }[];
}

function summarizeExpenses(
  period: string,
  rows: Expense[]
): PeriodBucketSummary {
  let businessExpense = 0;
  let personalExpense = 0;
  let businessGrossSales = 0;
  let otherIncome = 0;
  let mdrFees = 0;
  let cogsExpense = 0;
  let operationalExpense = 0;
  let salesCount = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let mdrFeeCount = 0;
  const catTotals = new Map<string, number>();

  for (const row of rows) {
    const amt = Math.round(Number(row.amount) || 0);
    const isBusiness = row.entityType !== "PERSONAL";

    if (row.type === "INCOME") {
      incomeCount += 1;
      if (
        isBusiness &&
        (row.accountingGroup === "SALES" || row.source === "WA_COMMERCE")
      ) {
        businessGrossSales += amt;
        salesCount += 1;
      } else {
        otherIncome += amt;
      }
    } else {
      const cat = row.category || "other";
      catTotals.set(cat, (catTotals.get(cat) || 0) + amt);

      if (!isBusiness) {
        personalExpense += amt;
        expenseCount += 1;
      } else {
        businessExpense += amt;
        if (isMdrFeeRow(row)) {
          mdrFees += amt;
          mdrFeeCount += 1;
        } else if (row.accountingGroup === "COGS") {
          cogsExpense += amt;
          expenseCount += 1;
        } else {
          operationalExpense += amt;
          expenseCount += 1;
        }
      }
    }
  }

  const totalIncome = businessGrossSales + otherIncome;
  const netSales = businessGrossSales - mdrFees;
  const netBusinessProfit = totalIncome - businessExpense;
  const topExpenseCategories = Array.from(catTotals.entries())
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  return {
    period,
    totalExpenseAll: businessExpense + personalExpense,
    businessExpense,
    personalExpense,
    businessGrossSales,
    otherIncome,
    totalIncome,
    mdrFees,
    netSales,
    cogsExpense,
    operationalExpense,
    netBusinessProfit,
    salesCount,
    incomeCount,
    expenseCount,
    mdrFeeCount,
    transactionCount: incomeCount + expenseCount,
    topExpenseCategories,
  };
}

function buildDeterministicFallback(
  todaySummary: PeriodBucketSummary,
  todayItems: Expense[],
  weekSummary: PeriodBucketSummary
): string {
  const lines: string[] = [
    `📊 *Ringkasan Hari Ini (${todaySummary.period})*`,
    `- Total Penjualan Kotor: *${formatRupiah(todaySummary.businessGrossSales)}* (${todaySummary.salesCount} transaksi)`,
  ];

  if (todaySummary.mdrFees > 0) {
    lines.push(
      `- Potongan MDR: -${formatRupiah(todaySummary.mdrFees)} | Penjualan Bersih: *${formatRupiah(todaySummary.netSales)}*`
    );
  }

  if (todaySummary.otherIncome > 0) {
    lines.push(`- Pemasukan Lain: *${formatRupiah(todaySummary.otherIncome)}*`);
  }

  lines.push(`- Total Pengeluaran: *${formatRupiah(todaySummary.totalExpenseAll)}*`);

  if (todaySummary.personalExpense > 0) {
    lines.push(
      `  (Bisnis: ${formatRupiah(todaySummary.businessExpense)} | Pribadi: ${formatRupiah(todaySummary.personalExpense)})`
    );
  }

  const nonMdrTodayItems = todayItems.filter((item) => !isMdrFeeRow(item));
  if (nonMdrTodayItems.length > 0) {
    lines.push("", "*Transaksi Hari Ini:*");
    for (const item of nonMdrTodayItems.slice(0, 6)) {
      const sign = item.type === "INCOME" ? "+" : "-";
      lines.push(`- ${item.title}: ${sign}${formatRupiah(item.amount)}`);
    }
  }

  lines.push(
    "",
    `7 hari terakhir: Penjualan ${formatRupiah(todaySummary.period ? weekSummary.businessGrossSales : 0)} (${weekSummary.salesCount} transaksi), Pengeluaran ${formatRupiah(weekSummary.totalExpenseAll)}, Laba Bisnis ${formatRupiah(weekSummary.netBusinessProfit)}.`
  );

  return lines.join("\n");
}

export async function answerMerchantFinancialQuestion(params: {
  userId: string;
  businessName?: string | null;
  question: string;
  timezone?: string | null;
}): Promise<string> {
  const tz = resolveUserTimezone(params.timezone);
  const tzLabel = getTimezoneShortLabel(tz);

  const now = new Date();
  const todayStr = toLocalDateKey(now, tz);
  const yesterdayStr = toLocalDateKey(
    new Date(now.getTime() - 24 * 60 * 60 * 1000),
    tz
  );
  const sevenDaysAgoStr = toLocalDateKey(
    new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
    tz
  );
  const currentMonthPrefix = todayStr.slice(0, 7); // YYYY-MM

  const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const allRows = await prisma.expense.findMany({
    where: {
      userId: params.userId,
      date: { gte: ninetyDaysAgo },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 500,
  });

  const rowsWithLocalDate = allRows.map((row) => ({
    row,
    localDate: toLocalDateKey(row.date, tz),
  }));

  const todayRows = rowsWithLocalDate
    .filter((x) => x.localDate === todayStr)
    .map((x) => x.row);
  const yesterdayRows = rowsWithLocalDate
    .filter((x) => x.localDate === yesterdayStr)
    .map((x) => x.row);
  const last7DaysRows = rowsWithLocalDate
    .filter((x) => x.localDate >= sevenDaysAgoStr && x.localDate <= todayStr)
    .map((x) => x.row);
  const thisMonthRows = rowsWithLocalDate
    .filter((x) => x.localDate.startsWith(currentMonthPrefix))
    .map((x) => x.row);

  const todaySummary = summarizeExpenses(todayStr, todayRows);
  const yesterdaySummary = summarizeExpenses(yesterdayStr, yesterdayRows);
  const last7DaysSummary = summarizeExpenses(
    `${sevenDaysAgoStr} s/d ${todayStr}`,
    last7DaysRows
  );
  const thisMonthSummary = summarizeExpenses(currentMonthPrefix, thisMonthRows);

  const fallbackText = buildDeterministicFallback(
    todaySummary,
    todayRows,
    last7DaysSummary
  );

  if (!process.env.GEMINI_API_KEY) {
    return fallbackText;
  }

  const nonMdrTodayRows = todayRows.filter((e) => !isMdrFeeRow(e));
  const nonMdrRecentRows = rowsWithLocalDate.filter(({ row }) => !isMdrFeeRow(row));

  const contextPayload = {
    businessName: params.businessName || "Usaha Anda",
    timezone: tz,
    timezoneLabel: tzLabel,
    todayDate: todayStr,
    summaries: {
      today: todaySummary,
      yesterday: yesterdaySummary,
      last7Days: last7DaysSummary,
      thisMonth: thisMonthSummary,
    },
    todayTransactions: nonMdrTodayRows.slice(0, 20).map((e) => ({
      title: e.title,
      amount: Math.round(e.amount),
      type: e.type,
      entityType: e.entityType,
      accountingGroup: e.accountingGroup,
      category: e.category,
      quantity: e.quantity,
      unit: e.unit,
    })),
    recentTransactions: nonMdrRecentRows
      .slice(0, 40)
      .map(({ row, localDate }) => ({
        date: localDate,
        title: row.title,
        amount: Math.round(row.amount),
        type: row.type,
        entityType: row.entityType,
        accountingGroup: row.accountingGroup,
        category: row.category,
      })),
  };

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        `Data pembukuan deterministik (IDR):\n${JSON.stringify(contextPayload)}\n\nPertanyaan Merchant:\n"${params.question}"`,
      ],
      config: {
        systemInstruction: WA_QA_SYSTEM_PROMPT,
        temperature: 0.2,
      },
    });

    const text = response.text
      ?.replace(/\u2014/g, " - ")
      .replace(/\*\*([^*]+)\*\*/g, "*$1*")
      .trim();
    return text || fallbackText;
  } catch (error) {
    console.error("WA Financial Q&A Gemini error, using deterministic fallback:", error);
    return fallbackText;
  }
}
