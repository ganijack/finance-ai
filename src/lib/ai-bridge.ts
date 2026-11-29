/**
 * Decoupled adapter implementing IMultimodalAIService for Track 2 (WhatsApp Bot).
 * Once Track 1 merges `src/services/ai/multimodal-service.ts`, bot-handler.ts
 * can swap directly to `multimodalAIService` with zero schema or contract changes.
 */
import { Prisma } from "@prisma/client";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { ai, MODEL_NAME } from "@/services/ai/gemini";
import { formatRupiah } from "@/lib/mdr";
import type { ExpenseCategory } from "@/types";
import type {
  AccountingGroup,
  CogsPriceHikeAlert,
  EntityType,
  ExtractedBookkeepingResult,
  ExtractedTransactionItem,
  IMultimodalAIService,
  InputChannel,
  TransactionType,
} from "@/types/contracts";

const VALID_CATEGORIES = new Set<ExpenseCategory>([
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
]);

const VALID_GROUPS = new Set<AccountingGroup>([
  "SALES",
  "COGS",
  "OPERATIONAL",
  "MDR_FEE",
  "OTHER",
]);

const VALID_ENTITIES = new Set<EntityType>(["BUSINESS", "PERSONAL"]);

function normalizeCategory(raw: string | undefined): ExpenseCategory {
  const lower = (raw || "other").toLowerCase().trim();
  if (lower === "subscriptions") return "subscription";
  if (VALID_CATEGORIES.has(lower as ExpenseCategory)) {
    return lower as ExpenseCategory;
  }
  return "other";
}

function normalizeGroup(
  raw: string | undefined,
  type: TransactionType
): AccountingGroup {
  const upper = (raw || "").toUpperCase().trim();
  if (VALID_GROUPS.has(upper as AccountingGroup)) {
    return upper as AccountingGroup;
  }
  return type === "INCOME" ? "SALES" : "OPERATIONAL";
}

function normalizeEntity(raw: string | undefined): EntityType {
  const upper = (raw || "BUSINESS").toUpperCase().trim();
  return VALID_ENTITIES.has(upper as EntityType)
    ? (upper as EntityType)
    : "BUSINESS";
}

function clampConfidence(val: unknown): number {
  const n = Number(val);
  if (Number.isNaN(n)) return 0.75;
  return Math.min(1, Math.max(0, n));
}

function sanitizeResult(
  channel: InputChannel,
  raw: Partial<ExtractedBookkeepingResult>
): ExtractedBookkeepingResult {
  const today = format(new Date(), "yyyy-MM-dd");
  const rawItems = Array.isArray(raw.items) ? raw.items : [];

  const items: ExtractedTransactionItem[] = rawItems.map((item) => {
    const type: TransactionType =
      String(item.type || "EXPENSE").toUpperCase() === "INCOME"
        ? "INCOME"
        : "EXPENSE";
    const quantity = Math.max(0.01, Number(item.quantity) || 1);
    const amount = Math.max(0, Math.round(Number(item.amount) || 0));
    const unitPrice =
      Number(item.unitPrice) > 0
        ? Math.round(Number(item.unitPrice))
        : Math.round(amount / quantity);
    const title = String(item.title || "Transaksi").trim();
    const accountingGroup = normalizeGroup(item.accountingGroup, type);

    return {
      title,
      normalizedMaterialName:
        accountingGroup === "COGS"
          ? String(item.normalizedMaterialName || title)
              .toLowerCase()
              .trim()
          : item.normalizedMaterialName?.toLowerCase().trim(),
      type,
      entityType: normalizeEntity(item.entityType),
      accountingGroup,
      category: normalizeCategory(item.category),
      quantity,
      unit: String(item.unit || "pcs").trim(),
      unitPrice,
      amount,
      date:
        item.date && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : today,
      notes: item.notes ? String(item.notes).trim() : undefined,
      confidence: clampConfidence(item.confidence),
    };
  });

  // Always compute grandTotal deterministically in code, never trust LLM arithmetic
  const grandTotal = items.reduce((sum, item) => sum + item.amount, 0);
  const overallConfidence =
    items.length > 0
      ? clampConfidence(
          raw.overallConfidence ??
            items.reduce((sum, i) => sum + i.confidence, 0) / items.length
        )
      : clampConfidence(raw.overallConfidence ?? 0);

  return {
    channel,
    storeName: raw.storeName ? String(raw.storeName).trim() : undefined,
    transcript: raw.transcript ? String(raw.transcript).trim() : undefined,
    grandTotal,
    overallConfidence,
    items,
  };
}

const BOOKKEEPING_JSON_SYSTEM_PROMPT = `You are FinanceAI, a multimodal MSME bookkeeping extractor for Indonesian merchants.
Extract financial transactions from receipt images, Indonesian/local-dialect voice notes, or casual WhatsApp text into STRICT JSON.

RULES:
1. Return ONLY valid JSON (no markdown, no backticks).
2. Segment multi-item messages or receipts into separate entries in "items".
3. Classify each item's:
   - "type": "INCOME" (sales, cash received, omzet, laku) or "EXPENSE" (purchases, raw materials, bills).
   - "entityType": "BUSINESS" (default for MSME store operations) or "PERSONAL" (explicitly personal spending).
   - "accountingGroup": "SALES" (for business income), "COGS" (raw materials/bahan baku/supplier inventory like minyak goreng, biji kopi, kemasan, gula, ayam, telur), "OPERATIONAL" (listrik, sewa, bensin, transportasi, gaji), or "OTHER".
   - "category": MUST be one of "food", "drink", "transportation", "shopping", "entertainment", "education", "bills", "health", "subscription", "other".
4. Extract "quantity", "unit" (e.g. "kg", "liter", "pcs", "pack", "porsi"), "unitPrice", and final "amount" (in IDR integer, after subtracting discounts). Do NOT emit subtotal/discount lines as separate items.
5. For COGS items, fill "normalizedMaterialName" with a clean generic Indonesian lowercase material name (e.g. "minyak goreng", "biji kopi", "cup plastik").
6. If audio is provided, include the Indonesian transcription in "transcript".

JSON SCHEMA:
{
  "storeName": "string (optional)",
  "transcript": "string (optional, for voice notes)",
  "overallConfidence": 0.95,
  "items": [
    {
      "title": "string",
      "normalizedMaterialName": "string (optional)",
      "type": "INCOME | EXPENSE",
      "entityType": "BUSINESS | PERSONAL",
      "accountingGroup": "SALES | COGS | OPERATIONAL | OTHER",
      "category": "food | drink | transportation | shopping | entertainment | education | bills | health | subscription | other",
      "quantity": 1,
      "unit": "pcs",
      "unitPrice": 15000,
      "amount": 15000,
      "date": "YYYY-MM-DD",
      "notes": "string (optional)",
      "confidence": 0.95
    }
  ]
}`;

export const aiBridge: IMultimodalAIService = {
  async parseReceiptBuffer(
    base64Data: string,
    mimeType: string
  ): Promise<ExtractedBookkeepingResult> {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }

    const today = format(new Date(), "yyyy-MM-dd");
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType,
          },
        },
        `Extract all line items from this supplier/expense receipt. Default date if unreadable: ${today}.`,
      ],
      config: {
        systemInstruction: BOOKKEEPING_JSON_SYSTEM_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const text = response.text;
    if (!text) throw new Error("Empty response from Gemini AI");
    return sanitizeResult("WA_RECEIPT", JSON.parse(text));
  },

  async parseVoiceNoteBuffer(
    base64Audio: string,
    mimeType: string
  ): Promise<ExtractedBookkeepingResult> {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }

    const today = format(new Date(), "yyyy-MM-dd");
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          inlineData: {
            data: base64Audio,
            mimeType,
          },
        },
        `Transcribe this WhatsApp voice note and extract all income/expense transactions. Current date: ${today}.`,
      ],
      config: {
        systemInstruction: BOOKKEEPING_JSON_SYSTEM_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const text = response.text;
    if (!text) throw new Error("Empty response from Gemini AI");
    return sanitizeResult("WA_VOICE", JSON.parse(text));
  },

  async parseCasualChat(text: string): Promise<ExtractedBookkeepingResult> {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }

    const today = format(new Date(), "yyyy-MM-dd");
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Current date: ${today}. Parse this merchant WhatsApp message into structured transactions:\n"${text}"`,
      config: {
        systemInstruction: BOOKKEEPING_JSON_SYSTEM_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const resText = response.text;
    if (!resText) throw new Error("Empty response from Gemini AI");
    return sanitizeResult("WA_TEXT", JSON.parse(resText));
  },

  async applyMerchantEditInstruction(
    currentDraft: ExtractedBookkeepingResult,
    editInstruction: string
  ): Promise<ExtractedBookkeepingResult> {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Current draft JSON:\n${JSON.stringify(currentDraft)}\n\nMerchant correction instruction:\n"${editInstruction}"\n\nApply ONLY the requested modification and return the updated JSON using the exact same schema.`,
      config: {
        systemInstruction: BOOKKEEPING_JSON_SYSTEM_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const resText = response.text;
    if (!resText) throw new Error("Empty response from Gemini AI");
    return sanitizeResult(currentDraft.channel, JSON.parse(resText));
  },

  async checkAndRecordCogsHikes(
    userId: string,
    items: ExtractedTransactionItem[],
    supplierName?: string,
    receiptId?: string
  ): Promise<CogsPriceHikeAlert[]> {
    const settings = await prisma.userSettings.findUnique({
      where: { userId },
      select: { cogsAlertThreshold: true },
    });
    const threshold = settings?.cogsAlertThreshold ?? 0.05;
    const alerts: CogsPriceHikeAlert[] = [];

    for (const item of items) {
      if (item.accountingGroup !== "COGS" || item.unitPrice <= 0) continue;

      const normalizedName = (item.normalizedMaterialName || item.title)
        .toLowerCase()
        .trim();
      const unit = (item.unit || "pcs").toLowerCase().trim();

      const previous = await prisma.rawMaterialPrice.findFirst({
        where: { userId, normalizedName, unit },
        orderBy: { recordedAt: "desc" },
      });

      await prisma.rawMaterialPrice.create({
        data: {
          userId,
          normalizedName,
          displayName: item.title,
          unit,
          unitPrice: item.unitPrice,
          supplierName: supplierName || null,
          receiptId: receiptId || null,
        },
      });

      if (previous && previous.unitPrice > 0) {
        const ratio =
          (item.unitPrice - previous.unitPrice) / previous.unitPrice;
        if (ratio >= threshold) {
          const pct = Number((ratio * 100).toFixed(1));
          const alertMessage = `⚠️ *Peringatan Kenaikan HPP (COGS Alert)*\nBahan: *${item.title}*\nHarga sebelumnya: ${formatRupiah(previous.unitPrice)}/${unit}\nHarga sekarang: ${formatRupiah(item.unitPrice)}/${unit} (*+${pct}%*)\nPertimbangkan evaluasi margin jual atau bandingkan supplier lain.`;

          alerts.push({
            materialName: item.title,
            normalizedName,
            unit,
            previousUnitPrice: previous.unitPrice,
            currentUnitPrice: item.unitPrice,
            percentageIncrease: pct,
            supplierName,
            alertMessage,
          });

          await prisma.notification.create({
            data: {
              userId,
              title: `Kenaikan HPP: ${item.title} (+${pct}%)`,
              message: `Harga ${item.title} naik dari ${formatRupiah(previous.unitPrice)}/${unit} menjadi ${formatRupiah(item.unitPrice)}/${unit}.`,
              type: "WARNING",
            },
          });
        }
      }
    }

    return alerts;
  },
};

export function isPrismaUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}
