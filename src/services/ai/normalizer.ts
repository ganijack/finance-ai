import { format } from "date-fns";
import type { ExpenseCategory } from "@/types";
import type {
  AccountingGroup,
  EntityType,
  ExtractedBookkeepingResult,
  ExtractedTransactionItem,
  InputChannel,
  TransactionType,
} from "@/types/contracts";

export const VALID_EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  "food",
  "drink",
  "transportation",
  "shopping",
  "entertainment",
  "education",
  "bills",
  "health",
  "subscription",
  "other",
] as const;

const VALID_CATEGORY_SET = new Set<string>(VALID_EXPENSE_CATEGORIES);

const CATEGORY_ALIASES: Record<string, ExpenseCategory> = {
  subscriptions: "subscription",
  langganan: "subscription",
  makanan: "food",
  bahan: "food",
  "bahan baku": "food",
  groceries: "food",
  grocery: "food",
  minuman: "drink",
  beverage: "drink",
  beverages: "drink",
  coffee: "drink",
  kopi: "drink",
  transport: "transportation",
  transportasi: "transportation",
  bensin: "transportation",
  ongkir: "transportation",
  delivery: "transportation",
  parkir: "transportation",
  belanja: "shopping",
  retail: "shopping",
  hiburan: "entertainment",
  pendidikan: "education",
  tagihan: "bills",
  listrik: "bills",
  air: "bills",
  internet: "bills",
  sewa: "bills",
  utilities: "bills",
  utility: "bills",
  kesehatan: "health",
  obat: "health",
  medical: "health",
  lainnya: "other",
  misc: "other",
};

const UNIT_ALIASES: Record<string, string> = {
  kg: "kg",
  kgs: "kg",
  kilo: "kg",
  kilogram: "kg",
  kilograms: "kg",
  g: "gram",
  gr: "gram",
  grm: "gram",
  gram: "gram",
  grams: "gram",
  l: "liter",
  lt: "liter",
  ltr: "liter",
  liter: "liter",
  litre: "liter",
  liters: "liter",
  ml: "ml",
  mililiter: "ml",
  milliliter: "ml",
  pc: "pcs",
  pcs: "pcs",
  piece: "pcs",
  pieces: "pcs",
  buah: "pcs",
  biji: "pcs",
  unit: "pcs",
  item: "pcs",
  x: "pcs",
  bks: "bungkus",
  bungkus: "bungkus",
  pak: "pack",
  pack: "pack",
  packs: "pack",
  paket: "pack",
  btl: "botol",
  botol: "botol",
  bottle: "botol",
  klg: "kaleng",
  kaleng: "kaleng",
  can: "kaleng",
  dus: "dus",
  karton: "dus",
  box: "box",
  kotak: "box",
  gls: "gelas",
  gelas: "gelas",
  cup: "gelas",
  porsi: "porsi",
  mangkok: "porsi",
  mangkuk: "porsi",
  piring: "porsi",
  lusin: "lusin",
  dozen: "lusin",
  ikat: "ikat",
  tabung: "tabung",
  karung: "karung",
  sak: "karung",
  sachet: "sachet",
  renteng: "renteng",
  galon: "galon",
  lembar: "lembar",
  roll: "roll",
  rol: "roll",
};

const NON_ITEM_RECEIPT_LINE_REGEX =
  /^(sub\s*-?\s*total|subtotal|total(\s+belanja|\s+bayar|\s+harga|\s+akhir)?|grand\s*total|ppn(\s*[\d.,]+%?)?|pb\s*1(\s*[\d.,]+%?)?|pajak(\s+.*)?|tax(\s*[\d.,]+%?)?|service(\s*charge)?(\s*[\d.,]+%?)?|diskon(\s+.*)?|discount(\s+.*)?|potongan(\s+.*)?|voucher(\s+.*)?|promo(\s+.*)?|cashback(\s+.*)?|tunai|cash|kembalian|kembali|change|pembulatan|rounding|qris|debit|kredit|transfer)$/i;

export function getTodayDateString(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function stripBase64DataUrlPrefix(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/^data:[^;]+;base64,(.+)$/i);
  return match ? match[1].trim() : trimmed;
}

export function normalizeMimeType(mimeType: string): string {
  return mimeType.split(";")[0].trim().toLowerCase();
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function normalizeNumber(raw: unknown, fallback = 0): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : fallback;
  }

  if (typeof raw === "string") {
    const cleaned = raw
      .trim()
      .replace(/^(rp\.?|idr)\s*/i, "")
      .replace(/\s+/g, "");

    if (!cleaned) return fallback;

    // Handle Indonesian thousands separators like "36.000" or "1.250.000"
    let normalized = cleaned;
    if (/^-?\d{1,3}(\.\d{3})+$/.test(normalized)) {
      normalized = normalized.replace(/\./g, "");
    } else if (/^-?\d{1,3}(,\d{3})+$/.test(normalized)) {
      normalized = normalized.replace(/,/g, "");
    } else if (/^-?\d+,\d{1,2}$/.test(normalized)) {
      normalized = normalized.replace(",", ".");
    }

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function clampConfidence(raw: unknown, fallback = 0.75): number {
  const num = normalizeNumber(raw, Number.NaN);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  const clamped = Math.min(1, Math.max(0, num));
  return Math.round(clamped * 1000) / 1000;
}

export function normalizeCategory(raw: unknown): ExpenseCategory {
  if (typeof raw !== "string") return "other";
  const key = raw.trim().toLowerCase();
  if (VALID_CATEGORY_SET.has(key)) {
    return key as ExpenseCategory;
  }
  return CATEGORY_ALIASES[key] ?? "other";
}

export function normalizeUnit(raw: unknown): string {
  if (typeof raw !== "string") return "pcs";
  const cleaned = raw.trim().toLowerCase().replace(/\.$/, "");
  if (!cleaned) return "pcs";
  return UNIT_ALIASES[cleaned] ?? cleaned;
}

export function normalizeMaterialName(
  rawName: unknown,
  fallbackTitle?: string
): string {
  const source =
    typeof rawName === "string" && rawName.trim().length > 0
      ? rawName
      : fallbackTitle ?? "";
  return source
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeDateString(
  raw: unknown,
  fallbackDate?: string
): string {
  const fallback = fallbackDate || getTodayDateString();
  if (typeof raw !== "string") return fallback;

  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  // Exact YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) {
      return trimmed;
    }
  }

  // ISO datetime prefix
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})[T\s]/);
  if (isoMatch) {
    const parsed = new Date(`${isoMatch[1]}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) {
      return isoMatch[1];
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY common on Indonesian receipts
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const candidate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const parsed = new Date(`${candidate}T00:00:00Z`);
      if (!Number.isNaN(parsed.getTime())) {
        return candidate;
      }
    }
  }

  const timestamp = Date.parse(trimmed);
  if (!Number.isNaN(timestamp)) {
    return format(new Date(timestamp), "yyyy-MM-dd");
  }

  return fallback;
}

export function normalizeTransactionType(
  raw: unknown,
  defaultType: TransactionType = "EXPENSE"
): TransactionType {
  if (typeof raw !== "string") return defaultType;
  const upper = raw.trim().toUpperCase();
  if (upper === "INCOME" || upper === "EXPENSE") {
    return upper;
  }
  return defaultType;
}

export function normalizeEntityType(
  raw: unknown,
  defaultEntity: EntityType = "BUSINESS"
): EntityType {
  if (typeof raw !== "string") return defaultEntity;
  const upper = raw.trim().toUpperCase();
  if (upper === "BUSINESS" || upper === "PERSONAL") {
    return upper;
  }
  return defaultEntity;
}

const VALID_ACCOUNTING_GROUPS = new Set<AccountingGroup>([
  "SALES",
  "COGS",
  "OPERATIONAL",
  "MDR_FEE",
  "OTHER",
]);

export function normalizeAccountingGroup(
  raw: unknown,
  type: TransactionType,
  entityType: EntityType,
  allowedGroups?: readonly AccountingGroup[]
): AccountingGroup {
  let group: AccountingGroup;

  if (
    typeof raw === "string" &&
    VALID_ACCOUNTING_GROUPS.has(raw.trim().toUpperCase() as AccountingGroup)
  ) {
    group = raw.trim().toUpperCase() as AccountingGroup;
  } else if (type === "INCOME") {
    group = entityType === "BUSINESS" ? "SALES" : "OTHER";
  } else {
    group = entityType === "BUSINESS" ? "OPERATIONAL" : "OTHER";
  }

  // Enforce accounting consistency
  if (type === "INCOME" && group !== "SALES" && group !== "OTHER") {
    group = entityType === "BUSINESS" ? "SALES" : "OTHER";
  }

  if (type === "EXPENSE" && group === "SALES") {
    group = entityType === "BUSINESS" ? "OPERATIONAL" : "OTHER";
  }

  if (entityType === "PERSONAL" && (group === "COGS" || group === "SALES")) {
    group = "OTHER";
  }

  if (allowedGroups && !allowedGroups.includes(group)) {
    if (allowedGroups.includes("OTHER")) {
      return "OTHER";
    }
    return allowedGroups[0];
  }

  return group;
}

export function isNonItemReceiptLine(title: string): boolean {
  return NON_ITEM_RECEIPT_LINE_REGEX.test(title.trim());
}

export interface NormalizeItemOptions {
  defaultDate: string;
  forceExpense?: boolean;
  allowedAccountingGroups?: readonly AccountingGroup[];
}

export function normalizeExtractedItem(
  raw: Record<string, unknown>,
  options: NormalizeItemOptions
): ExtractedTransactionItem {
  const title =
    typeof raw.title === "string" && raw.title.trim().length > 0
      ? raw.title.trim()
      : "Transaksi Tanpa Nama";

  const type: TransactionType = options.forceExpense
    ? "EXPENSE"
    : normalizeTransactionType(raw.type, "EXPENSE");

  const entityType = normalizeEntityType(raw.entityType, "BUSINESS");
  const accountingGroup = normalizeAccountingGroup(
    raw.accountingGroup,
    type,
    entityType,
    options.allowedAccountingGroups
  );
  const category = normalizeCategory(raw.category);

  const rawQuantity = normalizeNumber(raw.quantity, 1);
  const quantity = rawQuantity > 0 ? roundMoney(rawQuantity) : 1;
  const unit = normalizeUnit(raw.unit);

  const rawAmount = Math.max(0, normalizeNumber(raw.amount, 0));
  const rawUnitPrice = Math.max(0, normalizeNumber(raw.unitPrice, 0));

  let amount = rawAmount;
  let unitPrice = rawUnitPrice;

  if (amount === 0 && unitPrice > 0) {
    amount = roundMoney(unitPrice * quantity);
  } else if (amount > 0 && unitPrice === 0) {
    unitPrice = roundMoney(amount / quantity);
  } else if (amount > 0 && unitPrice > 0) {
    // Reconcile net unit price when discounts/edits altered the line total
    if (Math.abs(unitPrice * quantity - amount) > 1) {
      unitPrice = roundMoney(amount / quantity);
    }
  }

  const rawNormalizedMaterial =
    typeof raw.normalizedMaterialName === "string" &&
    raw.normalizedMaterialName.trim().length > 0
      ? normalizeMaterialName(raw.normalizedMaterialName, title)
      : accountingGroup === "COGS"
        ? normalizeMaterialName(title)
        : undefined;

  const date = normalizeDateString(raw.date, options.defaultDate);
  const notes =
    typeof raw.notes === "string" && raw.notes.trim().length > 0
      ? raw.notes.trim()
      : undefined;
  const confidence = clampConfidence(raw.confidence, 0.75);

  return {
    title,
    ...(rawNormalizedMaterial
      ? { normalizedMaterialName: rawNormalizedMaterial }
      : {}),
    type,
    entityType,
    accountingGroup,
    category,
    quantity,
    unit,
    unitPrice: roundMoney(unitPrice),
    amount: roundMoney(amount),
    date,
    ...(notes ? { notes } : {}),
    confidence,
  };
}

export function computeGrandTotal(items: ExtractedTransactionItem[]): number {
  const sum = items.reduce(
    (acc, item) => acc + Math.max(0, normalizeNumber(item.amount, 0)),
    0
  );
  return roundMoney(sum);
}

export function computeOverallConfidence(
  rawConfidence: unknown,
  items: ExtractedTransactionItem[]
): number {
  const parsed = normalizeNumber(rawConfidence, Number.NaN);
  if (Number.isFinite(parsed)) {
    return clampConfidence(parsed);
  }

  if (items.length === 0) {
    return 0;
  }

  const avg =
    items.reduce((acc, item) => acc + clampConfidence(item.confidence, 0.75), 0) /
    items.length;
  return Math.round(avg * 1000) / 1000;
}

export function normalizeBookkeepingResult(
  raw: Record<string, unknown>,
  options: {
    channel: InputChannel;
    defaultDate: string;
    forceExpense?: boolean;
    allowedAccountingGroups?: readonly AccountingGroup[];
    filterNonItemReceiptLines?: boolean;
    fallbackStoreName?: string;
    fallbackTranscript?: string;
  }
): ExtractedBookkeepingResult {
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const receiptDate = normalizeDateString(raw.date, options.defaultDate);

  let items = rawItems
    .filter(
      (entry): entry is Record<string, unknown> =>
        entry !== null && typeof entry === "object"
    )
    .map((entry) =>
      normalizeExtractedItem(entry, {
        defaultDate: receiptDate,
        forceExpense: options.forceExpense,
        allowedAccountingGroups: options.allowedAccountingGroups,
      })
    );

  if (options.filterNonItemReceiptLines) {
    items = items.filter(
      (item) => item.amount > 0 && !isNonItemReceiptLine(item.title)
    );
  }

  const grandTotal =
    items.length > 0
      ? computeGrandTotal(items)
      : Math.max(0, normalizeNumber(raw.grandTotal, 0));

  const overallConfidence = computeOverallConfidence(
    raw.overallConfidence ?? raw.confidence,
    items
  );

  const storeName =
    typeof raw.storeName === "string" && raw.storeName.trim().length > 0
      ? raw.storeName.trim()
      : typeof raw.store === "string" && raw.store.trim().length > 0
        ? raw.store.trim()
        : options.fallbackStoreName;

  const transcript =
    typeof raw.transcript === "string" && raw.transcript.trim().length > 0
      ? raw.transcript.trim()
      : options.fallbackTranscript;

  return {
    channel: options.channel,
    ...(storeName ? { storeName } : {}),
    ...(transcript ? { transcript } : {}),
    grandTotal,
    overallConfidence,
    items,
  };
}

export function safeParseAIJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("Empty response from AI");
  }

  // Strip optional markdown code fences if present
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
    }

    const firstBracket = candidate.indexOf("[");
    const lastBracket = candidate.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(candidate.slice(firstBracket, lastBracket + 1)) as T;
    }

    throw new Error("Invalid JSON returned by AI");
  }
}
