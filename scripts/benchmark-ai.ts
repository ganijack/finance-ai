import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { multimodalAIService } from "../src/services/ai/multimodal-service";
import { MODEL_NAME } from "../src/services/ai/gemini";
import { VALID_EXPENSE_CATEGORIES } from "../src/services/ai/normalizer";
import type {
  AccountingGroup,
  EntityType,
  ExtractedBookkeepingResult,
  ExtractedTransactionItem,
  TransactionType,
} from "../src/types/contracts";

type BenchmarkGroup =
  | "casual_expense"
  | "mixed_income_expense"
  | "business_personal"
  | "hitl_edit";

interface ExpectedItemSpec {
  keywords: string[];
  type: TransactionType;
  entityType: EntityType;
  accountingGroup: AccountingGroup;
  amount: number;
  quantity?: number;
}

interface CasualChatTestCase {
  id: string;
  group: Exclude<BenchmarkGroup, "hitl_edit">;
  kind: "casual_chat";
  description: string;
  inputText: string;
  expectedItems: ExpectedItemSpec[];
  expectedGrandTotal: number;
}

interface HitlEditTestCase {
  id: string;
  group: "hitl_edit";
  kind: "hitl_edit";
  description: string;
  initialDraft: ExtractedBookkeepingResult;
  editInstruction: string;
  expectedItems: ExpectedItemSpec[];
  expectedGrandTotal: number;
}

type BenchmarkTestCase = CasualChatTestCase | HitlEditTestCase;

interface CaseEvaluationResult {
  id: string;
  group: BenchmarkGroup;
  kind: BenchmarkTestCase["kind"];
  description: string;
  latencyMs: number;
  schemaValid: boolean;
  schemaErrors: string[];
  expectedItemCount: number;
  actualItemCount: number;
  intentMatches: number;
  entityMatches: number;
  accountingGroupMatches: number;
  nominalMatches: number;
  grandTotalMatch: boolean;
  expectedGrandTotal: number;
  actualGrandTotal: number | null;
  error?: string;
  output?: ExtractedBookkeepingResult;
}

const VALID_CHANNELS = new Set(["WA_RECEIPT", "WA_VOICE", "WA_TEXT"]);
const VALID_TYPES = new Set(["INCOME", "EXPENSE"]);
const VALID_ENTITIES = new Set(["BUSINESS", "PERSONAL"]);
const VALID_GROUPS = new Set([
  "SALES",
  "COGS",
  "OPERATIONAL",
  "MDR_FEE",
  "OTHER",
]);
const VALID_CATEGORIES = new Set<string>(VALID_EXPENSE_CATEGORIES);

const BENCHMARK_CASES: BenchmarkTestCase[] = [
  // =========================================================================
  // GROUP 1: CASUAL CHAT EXPENSE (SINGLE & MULTI-TRANSACTION) - 8 CASES
  // =========================================================================
  {
    id: "EXP-01",
    group: "casual_expense",
    kind: "casual_chat",
    description: "Single COGS purchase with liter unit",
    inputText: "tadi beli minyak goreng 2 liter 36rb",
    expectedItems: [
      {
        keywords: ["minyak"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 36000,
        quantity: 2,
      },
    ],
    expectedGrandTotal: 36000,
  },
  {
    id: "EXP-02",
    group: "casual_expense",
    kind: "casual_chat",
    description: "Multi-item COGS wholesale restock",
    inputText:
      "kulakan tepung terigu 5 kg 65rb, gula pasir 3 kg 51rb, sama telur 2 kg 56rb di agen",
    expectedItems: [
      {
        keywords: ["tepung"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 65000,
        quantity: 5,
      },
      {
        keywords: ["gula"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 51000,
        quantity: 3,
      },
      {
        keywords: ["telur"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 56000,
        quantity: 2,
      },
    ],
    expectedGrandTotal: 172000,
  },
  {
    id: "EXP-03",
    group: "casual_expense",
    kind: "casual_chat",
    description: "Unit-price multiplication using @ notation",
    inputText: "beli biji kopi arabika 3 kg @120rb sama susu uht 6 liter @19rb",
    expectedItems: [
      {
        keywords: ["kopi"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 360000,
        quantity: 3,
      },
      {
        keywords: ["susu"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 114000,
        quantity: 6,
      },
    ],
    expectedGrandTotal: 474000,
  },
  {
    id: "EXP-04",
    group: "casual_expense",
    kind: "casual_chat",
    description: "Indonesian colloquial slang numbers (goceng, ceban)",
    inputText: "bayar parkir goceng sama beli es batu ceban buat kedai",
    expectedItems: [
      {
        keywords: ["parkir"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "OPERATIONAL",
        amount: 5000,
      },
      {
        keywords: ["es batu", "es"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 10000,
      },
    ],
    expectedGrandTotal: 15000,
  },
  {
    id: "EXP-05",
    group: "casual_expense",
    kind: "casual_chat",
    description: "Operational utility bills for shop",
    inputText: "bayar token listrik warung 200rb sama wifi toko 150rb",
    expectedItems: [
      {
        keywords: ["listrik", "token"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "OPERATIONAL",
        amount: 200000,
      },
      {
        keywords: ["wifi", "internet"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "OPERATIONAL",
        amount: 150000,
      },
    ],
    expectedGrandTotal: 350000,
  },
  {
    id: "EXP-06",
    group: "casual_expense",
    kind: "casual_chat",
    description: "Mixed packaging COGS and delivery operational fee",
    inputText:
      "beli cup plastik 100 pcs 45rb, sedotan 2 pack 20rb, terus bayar ongkir gojek 18rb",
    expectedItems: [
      {
        keywords: ["cup"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 45000,
      },
      {
        keywords: ["sedotan"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 20000,
      },
      {
        keywords: ["ongkir", "gojek"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "OPERATIONAL",
        amount: 18000,
      },
    ],
    expectedGrandTotal: 83000,
  },
  {
    id: "EXP-07",
    group: "casual_expense",
    kind: "casual_chat",
    description: "Relative date with kilo unit",
    inputText: "kemarin sore kulakan ayam potong 4 kilo 140 ribu di pasar",
    expectedItems: [
      {
        keywords: ["ayam"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 140000,
        quantity: 4,
      },
    ],
    expectedGrandTotal: 140000,
  },
  {
    id: "EXP-08",
    group: "casual_expense",
    kind: "casual_chat",
    description: "Cooking gas and plastic bags COGS",
    inputText:
      "beli gas elpiji 3kg 2 tabung 44rb sama plastik kresek 3 pack 15rb",
    expectedItems: [
      {
        keywords: ["gas", "elpiji"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 44000,
      },
      {
        keywords: ["plastik", "kresek"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 15000,
      },
    ],
    expectedGrandTotal: 59000,
  },

  // =========================================================================
  // GROUP 2: INCOME & MIXED INCOME/EXPENSE - 8 CASES
  // =========================================================================
  {
    id: "MIX-01",
    group: "mixed_income_expense",
    kind: "casual_chat",
    description: "Mixed COGS purchase and cash coffee sales",
    inputText:
      "tadi beli minyak goreng 2 liter 36rb sama laku es kopi 4 gelas 60rb tunai",
    expectedItems: [
      {
        keywords: ["minyak"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 36000,
      },
      {
        keywords: ["kopi"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 60000,
      },
    ],
    expectedGrandTotal: 96000,
  },
  {
    id: "MIX-02",
    group: "mixed_income_expense",
    kind: "casual_chat",
    description: "Pure multi-product cash sales",
    inputText:
      "hari ini laku nasi goreng 12 porsi 180rb sama es teh 15 gelas 75rb",
    expectedItems: [
      {
        keywords: ["nasi goreng"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 180000,
      },
      {
        keywords: ["es teh", "teh"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 75000,
      },
    ],
    expectedGrandTotal: 255000,
  },
  {
    id: "MIX-03",
    group: "mixed_income_expense",
    kind: "casual_chat",
    description: "Afternoon revenue plus delivery fuel expense",
    inputText:
      "omzet sore ini 450rb tunai, tadi keluar uang buat bensin antar pesanan 25rb",
    expectedItems: [
      {
        keywords: ["omzet", "penjualan"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 450000,
      },
      {
        keywords: ["bensin"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "OPERATIONAL",
        amount: 25000,
      },
    ],
    expectedGrandTotal: 475000,
  },
  {
    id: "MIX-04",
    group: "mixed_income_expense",
    kind: "casual_chat",
    description: "Bakery sales plus butter and cocoa restock",
    inputText:
      "laku kue brownies 5 box 250rb, terus beli mentega 2 kg 80rb sama coklat bubuk 1 kg 65rb",
    expectedItems: [
      {
        keywords: ["brownies", "kue"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 250000,
      },
      {
        keywords: ["mentega"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 80000,
      },
      {
        keywords: ["coklat", "cokelat"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 65000,
      },
    ],
    expectedGrandTotal: 395000,
  },
  {
    id: "MIX-05",
    group: "mixed_income_expense",
    kind: "casual_chat",
    description: "Catering settlement using juta shorthand (1,5jt)",
    inputText: "terima pelunasan katering ibu sari 1,5jt transfer",
    expectedItems: [
      {
        keywords: ["katering", "pelunasan"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 1500000,
      },
    ],
    expectedGrandTotal: 1500000,
  },
  {
    id: "MIX-06",
    group: "mixed_income_expense",
    kind: "casual_chat",
    description: "Mixed coffee sales and condensed milk restock using k shorthand",
    inputText:
      "dapet penjualan kopi susu 8 gelas 120k, beli susu kental manis 4 kaleng 52k",
    expectedItems: [
      {
        keywords: ["kopi susu", "kopi"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 120000,
      },
      {
        keywords: ["susu kental", "skm", "susu"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 52000,
      },
    ],
    expectedGrandTotal: 172000,
  },
  {
    id: "MIX-07",
    group: "mixed_income_expense",
    kind: "casual_chat",
    description: "Business sales mixed with personal child medicine",
    inputText:
      "laku bakso 20 mangkok 300rb, terus ambil duit buat beli obat anak 45rb",
    expectedItems: [
      {
        keywords: ["bakso"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 300000,
      },
      {
        keywords: ["obat"],
        type: "EXPENSE",
        entityType: "PERSONAL",
        accountingGroup: "OTHER",
        amount: 45000,
      },
    ],
    expectedGrandTotal: 345000,
  },
  {
    id: "MIX-08",
    group: "mixed_income_expense",
    kind: "casual_chat",
    description: "Three-item morning warung recap (sales + COGS + operational)",
    inputText:
      "masuk kas jualan pagi 175rb, beli galon isi ulang 2 pcs 14rb, bayar iuran sampah pasar 10rb",
    expectedItems: [
      {
        keywords: ["jualan", "kas", "penjualan"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 175000,
      },
      {
        keywords: ["galon", "air"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 14000,
      },
      {
        keywords: ["sampah", "iuran"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "OPERATIONAL",
        amount: 10000,
      },
    ],
    expectedGrandTotal: 199000,
  },

  // =========================================================================
  // GROUP 3: BUSINESS VS PERSONAL ENTITY SEPARATION - 4 CASES
  // =========================================================================
  {
    id: "ENT-01",
    group: "business_personal",
    kind: "casual_chat",
    description: "Pure personal family expenses",
    inputText:
      "beli baju lebaran buat istri 250rb sama makan malam keluarga 120rb",
    expectedItems: [
      {
        keywords: ["baju"],
        type: "EXPENSE",
        entityType: "PERSONAL",
        accountingGroup: "OTHER",
        amount: 250000,
      },
      {
        keywords: ["makan"],
        type: "EXPENSE",
        entityType: "PERSONAL",
        accountingGroup: "OTHER",
        amount: 120000,
      },
    ],
    expectedGrandTotal: 370000,
  },
  {
    id: "ENT-02",
    group: "business_personal",
    kind: "casual_chat",
    description: "Business chili COGS vs personal cinema ticket",
    inputText:
      "beli cabai merah 2 kg 90rb buat warung, sama nonton bioskop sendiri 55rb",
    expectedItems: [
      {
        keywords: ["cabai", "cabe"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 90000,
      },
      {
        keywords: ["bioskop", "nonton"],
        type: "EXPENSE",
        entityType: "PERSONAL",
        accountingGroup: "OTHER",
        amount: 55000,
      },
    ],
    expectedGrandTotal: 145000,
  },
  {
    id: "ENT-03",
    group: "business_personal",
    kind: "casual_chat",
    description: "Personal motorcycle installment vs business stall rent",
    inputText:
      "bayar cicilan motor pribadi 850rb sama bayar sewa lapak bulan ini 1,2jt",
    expectedItems: [
      {
        keywords: ["cicilan", "motor"],
        type: "EXPENSE",
        entityType: "PERSONAL",
        accountingGroup: "OTHER",
        amount: 850000,
      },
      {
        keywords: ["sewa", "lapak"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "OPERATIONAL",
        amount: 1200000,
      },
    ],
    expectedGrandTotal: 2050000,
  },
  {
    id: "ENT-04",
    group: "business_personal",
    kind: "casual_chat",
    description: "Business stove repair vs personal skincare",
    inputText: "servis kompor warung 75rb, terus jajan skincare pribadi 110rb",
    expectedItems: [
      {
        keywords: ["kompor", "servis"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "OPERATIONAL",
        amount: 75000,
      },
      {
        keywords: ["skincare"],
        type: "EXPENSE",
        entityType: "PERSONAL",
        accountingGroup: "OTHER",
        amount: 110000,
      },
    ],
    expectedGrandTotal: 185000,
  },

  // =========================================================================
  // GROUP 4: HITL DRAFT EDIT SIMULATION - 4 CASES
  // =========================================================================
  {
    id: "EDIT-01",
    group: "hitl_edit",
    kind: "hitl_edit",
    description: "Update item price and recompute grandTotal deterministically",
    initialDraft: {
      channel: "WA_TEXT",
      grandTotal: 96000,
      overallConfidence: 0.92,
      items: [
        {
          title: "Minyak Goreng",
          normalizedMaterialName: "minyak goreng",
          type: "EXPENSE",
          entityType: "BUSINESS",
          accountingGroup: "COGS",
          category: "food",
          quantity: 2,
          unit: "liter",
          unitPrice: 18000,
          amount: 36000,
          date: "2026-11-29",
          confidence: 0.95,
        },
        {
          title: "Penjualan Es Kopi",
          type: "INCOME",
          entityType: "BUSINESS",
          accountingGroup: "SALES",
          category: "drink",
          quantity: 4,
          unit: "gelas",
          unitPrice: 15000,
          amount: 60000,
          date: "2026-11-29",
          confidence: 0.9,
        },
      ],
    },
    editInstruction: "ubah harga minyak jadi 34000",
    expectedItems: [
      {
        keywords: ["minyak"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 34000,
        quantity: 2,
      },
      {
        keywords: ["kopi"],
        type: "INCOME",
        entityType: "BUSINESS",
        accountingGroup: "SALES",
        amount: 60000,
        quantity: 4,
      },
    ],
    expectedGrandTotal: 94000,
  },
  {
    id: "EDIT-02",
    group: "hitl_edit",
    kind: "hitl_edit",
    description: "Delete second item from 3-item draft",
    initialDraft: {
      channel: "WA_RECEIPT",
      storeName: "Agen Sembako Jaya",
      grandTotal: 172000,
      overallConfidence: 0.91,
      items: [
        {
          title: "Tepung Terigu",
          normalizedMaterialName: "tepung terigu",
          type: "EXPENSE",
          entityType: "BUSINESS",
          accountingGroup: "COGS",
          category: "food",
          quantity: 5,
          unit: "kg",
          unitPrice: 13000,
          amount: 65000,
          date: "2026-11-29",
          confidence: 0.92,
        },
        {
          title: "Gula Pasir",
          normalizedMaterialName: "gula pasir",
          type: "EXPENSE",
          entityType: "BUSINESS",
          accountingGroup: "COGS",
          category: "food",
          quantity: 3,
          unit: "kg",
          unitPrice: 17000,
          amount: 51000,
          date: "2026-11-29",
          confidence: 0.91,
        },
        {
          title: "Telur Ayam",
          normalizedMaterialName: "telur ayam",
          type: "EXPENSE",
          entityType: "BUSINESS",
          accountingGroup: "COGS",
          category: "food",
          quantity: 2,
          unit: "kg",
          unitPrice: 28000,
          amount: 56000,
          date: "2026-11-29",
          confidence: 0.9,
        },
      ],
    },
    editInstruction: "hapus item kedua",
    expectedItems: [
      {
        keywords: ["tepung"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 65000,
      },
      {
        keywords: ["telur"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 56000,
      },
    ],
    expectedGrandTotal: 121000,
  },
  {
    id: "EDIT-03",
    group: "hitl_edit",
    kind: "hitl_edit",
    description: "Append new COGS item to existing draft",
    initialDraft: {
      channel: "WA_VOICE",
      transcript: "beli tepung terigu 5 kilo 65 ribu",
      grandTotal: 65000,
      overallConfidence: 0.93,
      items: [
        {
          title: "Tepung Terigu",
          normalizedMaterialName: "tepung terigu",
          type: "EXPENSE",
          entityType: "BUSINESS",
          accountingGroup: "COGS",
          category: "food",
          quantity: 5,
          unit: "kg",
          unitPrice: 13000,
          amount: 65000,
          date: "2026-11-29",
          confidence: 0.93,
        },
      ],
    },
    editInstruction: "tambah beli gula pasir 1 kg 17rb",
    expectedItems: [
      {
        keywords: ["tepung"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 65000,
      },
      {
        keywords: ["gula"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 17000,
      },
    ],
    expectedGrandTotal: 82000,
  },
  {
    id: "EDIT-04",
    group: "hitl_edit",
    kind: "hitl_edit",
    description: "Reclassify entity to PERSONAL and update quantity + price",
    initialDraft: {
      channel: "WA_TEXT",
      grandTotal: 100000,
      overallConfidence: 0.88,
      items: [
        {
          title: "Kopi Susu",
          type: "EXPENSE",
          entityType: "BUSINESS",
          accountingGroup: "COGS",
          category: "drink",
          quantity: 1,
          unit: "gelas",
          unitPrice: 25000,
          amount: 25000,
          date: "2026-11-29",
          confidence: 0.86,
        },
        {
          title: "Beras",
          normalizedMaterialName: "beras",
          type: "EXPENSE",
          entityType: "BUSINESS",
          accountingGroup: "COGS",
          category: "food",
          quantity: 5,
          unit: "kg",
          unitPrice: 15000,
          amount: 75000,
          date: "2026-11-29",
          confidence: 0.9,
        },
      ],
    },
    editInstruction:
      "kopi susu itu buat pribadi bukan usaha, terus berasnya 10 kg harga 150000",
    expectedItems: [
      {
        keywords: ["kopi"],
        type: "EXPENSE",
        entityType: "PERSONAL",
        accountingGroup: "OTHER",
        amount: 25000,
      },
      {
        keywords: ["beras"],
        type: "EXPENSE",
        entityType: "BUSINESS",
        accountingGroup: "COGS",
        amount: 150000,
        quantity: 10,
      },
    ],
    expectedGrandTotal: 175000,
  },
];

function loadDotEnvFiles(): void {
  const cwd = process.cwd();
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.join(cwd, filename);
    if (!fs.existsSync(filePath)) continue;

    const raw = fs.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const eqIndex = trimmed.indexOf("=");
      if (eqIndex <= 0) continue;

      const key = trimmed.slice(0, eqIndex).trim();
      let value = trimmed.slice(eqIndex + 1).trim();

      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  }
}

function validateBookkeepingSchema(
  result: ExtractedBookkeepingResult
): string[] {
  const errors: string[] = [];

  if (!result || typeof result !== "object") {
    return ["Result is not an object"];
  }

  if (!VALID_CHANNELS.has(result.channel)) {
    errors.push(`Invalid channel: ${String(result.channel)}`);
  }

  if (typeof result.grandTotal !== "number" || !Number.isFinite(result.grandTotal) || result.grandTotal < 0) {
    errors.push(`Invalid grandTotal: ${String(result.grandTotal)}`);
  }

  if (
    typeof result.overallConfidence !== "number" ||
    !Number.isFinite(result.overallConfidence) ||
    result.overallConfidence < 0 ||
    result.overallConfidence > 1
  ) {
    errors.push(`Invalid overallConfidence: ${String(result.overallConfidence)}`);
  }

  if (!Array.isArray(result.items)) {
    errors.push("items is not an array");
    return errors;
  }

  let computedSum = 0;

  result.items.forEach((item, idx) => {
    const prefix = `items[${idx}]`;
    if (typeof item.title !== "string" || item.title.trim().length === 0) {
      errors.push(`${prefix}.title must be non-empty string`);
    }
    if (!VALID_TYPES.has(item.type)) {
      errors.push(`${prefix}.type invalid: ${String(item.type)}`);
    }
    if (!VALID_ENTITIES.has(item.entityType)) {
      errors.push(`${prefix}.entityType invalid: ${String(item.entityType)}`);
    }
    if (!VALID_GROUPS.has(item.accountingGroup)) {
      errors.push(
        `${prefix}.accountingGroup invalid: ${String(item.accountingGroup)}`
      );
    }
    if (!VALID_CATEGORIES.has(item.category)) {
      errors.push(`${prefix}.category invalid: ${String(item.category)}`);
    }
    if (typeof item.quantity !== "number" || item.quantity <= 0) {
      errors.push(`${prefix}.quantity must be > 0`);
    }
    if (typeof item.unit !== "string" || item.unit.trim().length === 0) {
      errors.push(`${prefix}.unit must be non-empty string`);
    }
    if (typeof item.unitPrice !== "number" || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      errors.push(`${prefix}.unitPrice invalid`);
    }
    if (typeof item.amount !== "number" || !Number.isFinite(item.amount) || item.amount < 0) {
      errors.push(`${prefix}.amount invalid`);
    } else {
      computedSum += item.amount;
    }
    if (typeof item.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
      errors.push(`${prefix}.date invalid format: ${String(item.date)}`);
    }
    if (
      typeof item.confidence !== "number" ||
      item.confidence < 0 ||
      item.confidence > 1
    ) {
      errors.push(`${prefix}.confidence out of [0,1]`);
    }
  });

  if (Math.abs(computedSum - result.grandTotal) > 1) {
    errors.push(
      `grandTotal (${result.grandTotal}) does not match sum of items (${computedSum})`
    );
  }

  return errors;
}

function scoreItemPair(
  expected: ExpectedItemSpec,
  actual: ExtractedTransactionItem
): number {
  const haystack = `${actual.title} ${actual.normalizedMaterialName ?? ""} ${actual.notes ?? ""}`.toLowerCase();
  let score = 0;

  if (expected.keywords.some((kw) => haystack.includes(kw.toLowerCase()))) {
    score += 50;
  }
  if (Math.abs(actual.amount - expected.amount) <= 1) {
    score += 30;
  }
  if (actual.type === expected.type) {
    score += 15;
  }
  if (actual.entityType === expected.entityType) {
    score += 5;
  }

  return score;
}

function matchExpectedItems(
  expectedItems: ExpectedItemSpec[],
  actualItems: ExtractedTransactionItem[]
): {
  intentMatches: number;
  entityMatches: number;
  accountingGroupMatches: number;
  nominalMatches: number;
} {
  const usedActualIndices = new Set<number>();
  let intentMatches = 0;
  let entityMatches = 0;
  let accountingGroupMatches = 0;
  let nominalMatches = 0;

  for (const expected of expectedItems) {
    let bestIdx = -1;
    let bestScore = -1;

    actualItems.forEach((actual, idx) => {
      if (usedActualIndices.has(idx)) return;
      const score = scoreItemPair(expected, actual);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });

    if (bestIdx === -1) continue;
    usedActualIndices.add(bestIdx);
    const matched = actualItems[bestIdx];

    if (matched.type === expected.type) intentMatches += 1;
    if (matched.entityType === expected.entityType) entityMatches += 1;
    if (matched.accountingGroup === expected.accountingGroup) {
      accountingGroupMatches += 1;
    }
    if (Math.abs(matched.amount - expected.amount) <= 1) {
      nominalMatches += 1;
    }
  }

  return {
    intentMatches,
    entityMatches,
    accountingGroupMatches,
    nominalMatches,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runCaseWithRetry(
  testCase: BenchmarkTestCase,
  maxRetries = 2
): Promise<{ result: ExtractedBookkeepingResult; latencyMs: number }> {
  let attempt = 0;

  while (true) {
    const start = performance.now();
    try {
      const result =
        testCase.kind === "casual_chat"
          ? await multimodalAIService.parseCasualChat(testCase.inputText)
          : await multimodalAIService.applyMerchantEditInstruction(
              testCase.initialDraft,
              testCase.editInstruction
            );
      const latencyMs = Math.round(performance.now() - start);
      return { result, latencyMs };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      const isRateLimited = /429|rate\s*limit|resource_exhausted|quota/i.test(msg);

      if (isRateLimited && attempt < maxRetries) {
        attempt += 1;
        const backoffMs = 1500 * Math.pow(2, attempt);
        console.warn(
          `[RETRY ${attempt}/${maxRetries}] ${testCase.id} hit rate limit; waiting ${backoffMs}ms...`
        );
        await sleep(backoffMs);
        continue;
      }

      throw error;
    }
  }
}

function parseCliArgs(argv: string[]): {
  delayMs: number;
  limit: number | null;
  outputPath: string;
  dryRun: boolean;
} {
  let delayMs = 350;
  let limit: number | null = null;
  let outputPath = path.join(process.cwd(), "scripts", "benchmark-results.json");
  let dryRun = false;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--delay-ms=")) {
      const val = Number(arg.split("=")[1]);
      if (Number.isFinite(val) && val >= 0) delayMs = val;
    } else if (arg.startsWith("--limit=")) {
      const val = Number(arg.split("=")[1]);
      if (Number.isFinite(val) && val > 0) limit = Math.floor(val);
    } else if (arg.startsWith("--output=")) {
      const val = arg.split("=")[1]?.trim();
      if (val) outputPath = path.resolve(process.cwd(), val);
    }
  }

  return { delayMs, limit, outputPath, dryRun };
}

function pct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 10000) / 100;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return sorted[idx];
}

function pad(str: string, width: number, align: "left" | "right" = "left"): string {
  const s = str.length > width ? `${str.slice(0, width - 1)}…` : str;
  return align === "right" ? s.padStart(width) : s.padEnd(width);
}

function printSummaryTables(
  results: CaseEvaluationResult[],
  summary: {
    totalCases: number;
    totalExpectedItems: number;
    schemaValidityRate: number;
    intentTypeAccuracy: number;
    entityTypeAccuracy: number;
    accountingGroupAccuracy: number;
    nominalExtractionAccuracy: number;
    grandTotalAccuracy: number;
    averageLatencyMs: number;
    minLatencyMs: number;
    maxLatencyMs: number;
    p95LatencyMs: number;
  }
): void {
  console.log("\n=== PER-CASE EVALUATION RESULTS ===");
  const header = [
    pad("ID", 8),
    pad("Group", 21),
    pad("Schema", 7),
    pad("Items", 7),
    pad("Intent", 7),
    pad("Nominal", 8),
    pad("Total", 6),
    pad("Latency", 9, "right"),
  ].join(" | ");

  const divider = "-".repeat(header.length);
  console.log(divider);
  console.log(header);
  console.log(divider);

  for (const r of results) {
    const row = [
      pad(r.id, 8),
      pad(r.group, 21),
      pad(r.schemaValid ? "PASS" : "FAIL", 7),
      pad(`${r.actualItemCount}/${r.expectedItemCount}`, 7),
      pad(`${r.intentMatches}/${r.expectedItemCount}`, 7),
      pad(`${r.nominalMatches}/${r.expectedItemCount}`, 8),
      pad(r.grandTotalMatch ? "OK" : "DIFF", 6),
      pad(`${r.latencyMs} ms`, 9, "right"),
    ].join(" | ");
    console.log(row);
    if (r.error) {
      console.log(`   -> ERROR: ${r.error}`);
    } else if (r.schemaErrors.length > 0) {
      console.log(`   -> SCHEMA: ${r.schemaErrors.join("; ")}`);
    }
  }
  console.log(divider);

  console.log("\n=== PKM-KC RQ3 BENCHMARK SUMMARY ===");
  const metricRows: [string, string][] = [
    ["Model", MODEL_NAME],
    ["Total Test Cases", String(summary.totalCases)],
    ["Total Expected Line-Items", String(summary.totalExpectedItems)],
    ["JSON Schema Validity Rate", `${summary.schemaValidityRate.toFixed(2)}%`],
    [
      "Intent/Type Classification Accuracy",
      `${summary.intentTypeAccuracy.toFixed(2)}%`,
    ],
    [
      "Entity (Business/Personal) Accuracy",
      `${summary.entityTypeAccuracy.toFixed(2)}%`,
    ],
    [
      "Accounting Group Accuracy",
      `${summary.accountingGroupAccuracy.toFixed(2)}%`,
    ],
    [
      "Nominal Extraction Accuracy",
      `${summary.nominalExtractionAccuracy.toFixed(2)}%`,
    ],
    ["Grand Total Exact Match Rate", `${summary.grandTotalAccuracy.toFixed(2)}%`],
    ["Average Latency", `${summary.averageLatencyMs.toFixed(1)} ms`],
    [
      "Latency (Min / P95 / Max)",
      `${summary.minLatencyMs} ms / ${summary.p95LatencyMs} ms / ${summary.maxLatencyMs} ms`,
    ],
  ];

  const mDivider = "-".repeat(58);
  console.log(mDivider);
  for (const [label, value] of metricRows) {
    console.log(`${pad(label, 38)} | ${pad(value, 17, "right")}`);
  }
  console.log(mDivider);
}

async function main(): Promise<void> {
  loadDotEnvFiles();
  const { delayMs, limit, outputPath, dryRun } = parseCliArgs(
    process.argv.slice(2)
  );

  const selectedCases = limit
    ? BENCHMARK_CASES.slice(0, limit)
    : BENCHMARK_CASES;

  if (dryRun) {
    console.log(
      `[DRY-RUN] Loaded ${selectedCases.length} benchmark cases across 4 groups.`
    );
    const totalExpected = selectedCases.reduce(
      (sum, c) => sum + c.expectedItems.length,
      0
    );
    console.log(
      `[DRY-RUN] Total expected items: ${totalExpected}. Schema validator ready.`
    );
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    console.error(
      "ERROR: GEMINI_API_KEY is not set. Add GEMINI_API_KEY to .env or environment variables before running benchmark-ai.ts."
    );
    process.exit(1);
  }

  console.log(
    `Starting FinanceAI RQ3 Benchmark (${selectedCases.length} cases, model=${MODEL_NAME}, delay=${delayMs}ms)...`
  );

  const results: CaseEvaluationResult[] = [];

  for (let i = 0; i < selectedCases.length; i += 1) {
    const testCase = selectedCases[i];
    process.stdout.write(
      `[${i + 1}/${selectedCases.length}] Running ${testCase.id} (${testCase.group})... `
    );

    const startFallback = performance.now();
    try {
      const { result, latencyMs } = await runCaseWithRetry(testCase);
      const schemaErrors = validateBookkeepingSchema(result);
      const schemaValid = schemaErrors.length === 0;
      const matched = matchExpectedItems(testCase.expectedItems, result.items);
      const grandTotalMatch =
        Math.abs(result.grandTotal - testCase.expectedGrandTotal) <= 1;

      results.push({
        id: testCase.id,
        group: testCase.group,
        kind: testCase.kind,
        description: testCase.description,
        latencyMs,
        schemaValid,
        schemaErrors,
        expectedItemCount: testCase.expectedItems.length,
        actualItemCount: result.items.length,
        intentMatches: matched.intentMatches,
        entityMatches: matched.entityMatches,
        accountingGroupMatches: matched.accountingGroupMatches,
        nominalMatches: matched.nominalMatches,
        grandTotalMatch,
        expectedGrandTotal: testCase.expectedGrandTotal,
        actualGrandTotal: result.grandTotal,
        output: result,
      });

      console.log(
        `${schemaValid ? "OK" : "SCHEMA_ERR"} (${latencyMs}ms, nominal ${matched.nominalMatches}/${testCase.expectedItems.length})`
      );
    } catch (error: unknown) {
      const latencyMs = Math.round(performance.now() - startFallback);
      const errMsg = error instanceof Error ? error.message : String(error);

      results.push({
        id: testCase.id,
        group: testCase.group,
        kind: testCase.kind,
        description: testCase.description,
        latencyMs,
        schemaValid: false,
        schemaErrors: [errMsg],
        expectedItemCount: testCase.expectedItems.length,
        actualItemCount: 0,
        intentMatches: 0,
        entityMatches: 0,
        accountingGroupMatches: 0,
        nominalMatches: 0,
        grandTotalMatch: false,
        expectedGrandTotal: testCase.expectedGrandTotal,
        actualGrandTotal: null,
        error: errMsg,
      });

      console.log(`FAILED (${latencyMs}ms): ${errMsg}`);
    }

    if (delayMs > 0 && i < selectedCases.length - 1) {
      await sleep(delayMs);
    }
  }

  const totalCases = results.length;
  const totalExpectedItems = results.reduce(
    (sum, r) => sum + r.expectedItemCount,
    0
  );
  const schemaValidCount = results.filter((r) => r.schemaValid).length;
  const totalIntentMatches = results.reduce(
    (sum, r) => sum + r.intentMatches,
    0
  );
  const totalEntityMatches = results.reduce(
    (sum, r) => sum + r.entityMatches,
    0
  );
  const totalGroupMatches = results.reduce(
    (sum, r) => sum + r.accountingGroupMatches,
    0
  );
  const totalNominalMatches = results.reduce(
    (sum, r) => sum + r.nominalMatches,
    0
  );
  const totalGrandTotalMatches = results.filter((r) => r.grandTotalMatch).length;
  const latencies = results.map((r) => r.latencyMs);
  const averageLatencyMs =
    latencies.length > 0
      ? Math.round(
          (latencies.reduce((sum, ms) => sum + ms, 0) / latencies.length) * 100
        ) / 100
      : 0;

  const summary = {
    totalCases,
    totalExpectedItems,
    schemaValidityRate: pct(schemaValidCount, totalCases),
    intentTypeAccuracy: pct(totalIntentMatches, totalExpectedItems),
    entityTypeAccuracy: pct(totalEntityMatches, totalExpectedItems),
    accountingGroupAccuracy: pct(totalGroupMatches, totalExpectedItems),
    nominalExtractionAccuracy: pct(totalNominalMatches, totalExpectedItems),
    grandTotalAccuracy: pct(totalGrandTotalMatches, totalCases),
    averageLatencyMs,
    minLatencyMs: latencies.length > 0 ? Math.min(...latencies) : 0,
    maxLatencyMs: latencies.length > 0 ? Math.max(...latencies) : 0,
    p95LatencyMs: percentile(latencies, 95),
  };

  const groups: BenchmarkGroup[] = [
    "casual_expense",
    "mixed_income_expense",
    "business_personal",
    "hitl_edit",
  ];

  const byGroup = Object.fromEntries(
    groups.map((group) => {
      const subset = results.filter((r) => r.group === group);
      const subItems = subset.reduce((s, r) => s + r.expectedItemCount, 0);
      const subLat = subset.map((r) => r.latencyMs);
      return [
        group,
        {
          cases: subset.length,
          expectedItems: subItems,
          schemaValidityRate: pct(
            subset.filter((r) => r.schemaValid).length,
            subset.length
          ),
          intentTypeAccuracy: pct(
            subset.reduce((s, r) => s + r.intentMatches, 0),
            subItems
          ),
          entityTypeAccuracy: pct(
            subset.reduce((s, r) => s + r.entityMatches, 0),
            subItems
          ),
          accountingGroupAccuracy: pct(
            subset.reduce((s, r) => s + r.accountingGroupMatches, 0),
            subItems
          ),
          nominalExtractionAccuracy: pct(
            subset.reduce((s, r) => s + r.nominalMatches, 0),
            subItems
          ),
          averageLatencyMs:
            subLat.length > 0
              ? Math.round(
                  (subLat.reduce((s, ms) => s + ms, 0) / subLat.length) * 100
                ) / 100
              : 0,
        },
      ];
    })
  );

  printSummaryTables(results, summary);

  const reportPayload = {
    metadata: {
      executedAt: new Date().toISOString(),
      model: MODEL_NAME,
      totalCases,
      delayMs,
    },
    summary,
    byGroup,
    results,
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(reportPayload, null, 2), "utf8");
  console.log(`\nSaved benchmark report to: ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error("Benchmark script failed:", error);
  process.exit(1);
});
