import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { resolveUserTimezone, toLocalDateKey } from "@/lib/timezone";
import type {
  AccountingGroup,
  DeterministicFinancialStatement,
  EntityType,
  LedgerPeriodFilter,
} from "@/types/contracts";

export interface DailyCashFlowEntry {
  date: string; // YYYY-MM-DD
  inflow: number;
  outflow: number;
  mdrFees: number;
  cogs: number;
  operational: number;
  netCashFlow: number;
  runningBalance: number;
}

export interface CashFlowSummary {
  salesInflow: number;
  otherInflow: number;
  totalInflows: number;
  mdrOutflows: number;
  cogsOutflows: number;
  operationalOutflows: number;
  totalOutflows: number;
  netCashFlow: number;
}

export interface LedgerTransactionRow {
  id: string;
  date: string;
  title: string;
  type: "INCOME" | "EXPENSE";
  entityType: EntityType;
  accountingGroup: AccountingGroup;
  category: string;
  source: string;
  amount: number;
  notes: string | null;
}

export interface DetailedFinancialReport {
  statement: DeterministicFinancialStatement;
  cashFlowSummary: CashFlowSummary;
  dailyCashFlow: DailyCashFlowEntry[];
  transactions: LedgerTransactionRow[];
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roundPercent(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeEntityFilter(
  entityType?: EntityType | "ALL"
): EntityType | "ALL" {
  if (entityType === "BUSINESS" || entityType === "PERSONAL") {
    return entityType;
  }
  return "ALL";
}

function normalizeAccountingGroup(
  rawGroup: string | null | undefined,
  rawType: string,
  rawSource: string
): AccountingGroup {
  const group = (rawGroup || "").toUpperCase();
  const type = rawType.toUpperCase();
  const source = rawSource.toUpperCase();

  if (type === "INCOME") {
    if (group === "SALES" || source === "WA_COMMERCE") {
      return "SALES";
    }
    return "OTHER";
  }

  if (group === "MDR_FEE" || source === "MIDTRANS_MDR") {
    return "MDR_FEE";
  }
  if (group === "COGS") {
    return "COGS";
  }
  if (group === "OTHER") {
    return "OTHER";
  }
  return "OPERATIONAL";
}

export function formatPeriodLabel(
  startDate: Date,
  endDate: Date,
  timezone?: string | null
): string {
  const formatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: resolveUserTimezone(timezone),
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${formatter.format(startDate)} - ${formatter.format(endDate)}`;
}

/**
 * Computes a 100% deterministic financial statement and daily cash flow ledger
 * directly from PostgreSQL `Expense` rows. Zero LLM math is involved.
 */
export async function getDetailedFinancialReport(
  filter: LedgerPeriodFilter
): Promise<DetailedFinancialReport> {
  const entityType = normalizeEntityFilter(filter.entityType);

  const where: Prisma.ExpenseWhereInput = {
    userId: filter.userId,
    date: {
      gte: filter.startDate,
      lte: filter.endDate,
    },
    ...(entityType !== "ALL" ? { entityType } : {}),
  };

  const rows = await prisma.expense.findMany({
    where,
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      amount: true,
      category: true,
      date: true,
      notes: true,
      source: true,
      type: true,
      entityType: true,
      accountingGroup: true,
    },
  });

  let grossSales = 0;
  let otherIncome = 0;
  let totalMdrFees = 0;
  let totalCogs = 0;
  let operationalExpenses = 0;
  let totalExpenseAmount = 0;
  let nonMdrTransactionCount = 0;

  const resolvedTimezone = resolveUserTimezone(filter.timezone);

  const categoryTotals = new Map<string, number>();
  const dailyMap = new Map<
    string,
    {
      inflow: number;
      outflow: number;
      mdrFees: number;
      cogs: number;
      operational: number;
    }
  >();

  const transactions: LedgerTransactionRow[] = [];

  for (const row of rows) {
    const amount = Number.isFinite(row.amount) ? Math.abs(row.amount) : 0;
    const txType: "INCOME" | "EXPENSE" =
      (row.type || "EXPENSE").toUpperCase() === "INCOME" ? "INCOME" : "EXPENSE";
    const txEntity: EntityType =
      (row.entityType || "BUSINESS").toUpperCase() === "PERSONAL"
        ? "PERSONAL"
        : "BUSINESS";
    const source = (row.source || "MANUAL").toUpperCase();
    const accountingGroup = normalizeAccountingGroup(
      row.accountingGroup,
      txType,
      source
    );
    const dateKey = toLocalDateKey(row.date, resolvedTimezone);

    if (accountingGroup !== "MDR_FEE") {
      nonMdrTransactionCount += 1;
    }

    const bucket = dailyMap.get(dateKey) ?? {
      inflow: 0,
      outflow: 0,
      mdrFees: 0,
      cogs: 0,
      operational: 0,
    };

    if (txType === "INCOME") {
      if (accountingGroup === "SALES") {
        grossSales += amount;
      } else {
        otherIncome += amount;
      }
      bucket.inflow += amount;
    } else {
      if (accountingGroup === "MDR_FEE") {
        totalMdrFees += amount;
        bucket.mdrFees += amount;
      } else if (accountingGroup === "COGS") {
        totalCogs += amount;
        bucket.cogs += amount;
      } else {
        operationalExpenses += amount;
        bucket.operational += amount;
      }

      bucket.outflow += amount;
      totalExpenseAmount += amount;

      const categoryName = row.category?.trim() || "Other";
      categoryTotals.set(
        categoryName,
        (categoryTotals.get(categoryName) ?? 0) + amount
      );
    }

    dailyMap.set(dateKey, bucket);

    transactions.push({
      id: row.id,
      date: row.date.toISOString(),
      title: row.title,
      type: txType,
      entityType: txEntity,
      accountingGroup,
      category: row.category || "Other",
      source,
      amount: roundMoney(amount),
      notes: row.notes,
    });
  }

  const roundedGrossSales = roundMoney(grossSales);
  const roundedOtherIncome = roundMoney(otherIncome);
  const totalIncome = roundMoney(roundedGrossSales + roundedOtherIncome);
  const roundedMdrFees = roundMoney(totalMdrFees);
  const netSales = roundMoney(roundedGrossSales - roundedMdrFees);
  const roundedCogs = roundMoney(totalCogs);
  const grossProfit = roundMoney(netSales - roundedCogs);
  const grossMarginPercent =
    netSales > 0 ? roundPercent((grossProfit / netSales) * 100) : 0;
  const roundedOperational = roundMoney(operationalExpenses);
  const netProfit = roundMoney(
    totalIncome - roundedMdrFees - roundedCogs - roundedOperational
  );

  const topExpenseCategories = Array.from(categoryTotals.entries())
    .map(([category, total]) => ({
      category,
      total: roundMoney(total),
      percentage:
        totalExpenseAmount > 0
          ? roundPercent((total / totalExpenseAmount) * 100)
          : 0,
    }))
    .sort((a, b) => b.total - a.total);

  let runningBalance = 0;
  const dailyCashFlow: DailyCashFlowEntry[] = Array.from(dailyMap.entries())
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, bucket]) => {
      const inflow = roundMoney(bucket.inflow);
      const outflow = roundMoney(bucket.outflow);
      const netCashFlow = roundMoney(inflow - outflow);
      runningBalance = roundMoney(runningBalance + netCashFlow);

      return {
        date,
        inflow,
        outflow,
        mdrFees: roundMoney(bucket.mdrFees),
        cogs: roundMoney(bucket.cogs),
        operational: roundMoney(bucket.operational),
        netCashFlow,
        runningBalance,
      };
    });

  const totalOutflows = roundMoney(
    roundedMdrFees + roundedCogs + roundedOperational
  );

  const statement: DeterministicFinancialStatement = {
    periodLabel: formatPeriodLabel(
      filter.startDate,
      filter.endDate,
      resolvedTimezone
    ),
    entityType,
    grossSales: roundedGrossSales,
    otherIncome: roundedOtherIncome,
    totalIncome,
    totalMdrFees: roundedMdrFees,
    netSales,
    totalCogs: roundedCogs,
    grossProfit,
    grossMarginPercent,
    operationalExpenses: roundedOperational,
    netProfit,
    transactionCount:
      nonMdrTransactionCount > 0 ? nonMdrTransactionCount : rows.length,
    topExpenseCategories,
  };

  const cashFlowSummary: CashFlowSummary = {
    salesInflow: roundedGrossSales,
    otherInflow: roundedOtherIncome,
    totalInflows: totalIncome,
    mdrOutflows: roundedMdrFees,
    cogsOutflows: roundedCogs,
    operationalOutflows: roundedOperational,
    totalOutflows,
    netCashFlow: roundMoney(totalIncome - totalOutflows),
  };

  return {
    statement,
    cashFlowSummary,
    dailyCashFlow,
    transactions,
  };
}

/**
 * Contract implementation for `ILedgerAndAdvisorService.getDeterministicStatement`.
 */
export async function getDeterministicStatement(
  filter: LedgerPeriodFilter
): Promise<DeterministicFinancialStatement> {
  const { statement } = await getDetailedFinancialReport(filter);
  return statement;
}
