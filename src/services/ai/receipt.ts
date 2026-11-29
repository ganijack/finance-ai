import { ai, getAIClient, MODEL_NAME } from "./gemini";
import {
  getTodayDateString,
  normalizeBookkeepingResult,
  normalizeMimeType,
  safeParseAIJson,
  stripBase64DataUrlPrefix,
} from "./normalizer";
import {
  getReceiptLineItemPrompt,
  RECEIPT_LINE_ITEM_SYSTEM_PROMPT,
} from "./prompts";
import type {
  AccountingGroup,
  ExtractedBookkeepingResult,
} from "@/types/contracts";

export interface ReceiptItem {
  title: string;
  amount: number;
  category: string;
  notes?: string;
}

export interface ParsedReceipt {
  store: string;
  date: string;
  total: number;
  items: ReceiptItem[];
  confidence: number;
}

const RECEIPT_ALLOWED_GROUPS: readonly AccountingGroup[] = [
  "COGS",
  "OPERATIONAL",
  "OTHER",
] as const;

const RECEIPT_SYSTEM_PROMPT = `You are a financial AI assistant specialized in scanning and extracting data from receipts and invoices.
Your goal is to parse the image or PDF provided and extract structured financial data into a precise JSON format.

RULES:
1. Return ONLY valid JSON. No markdown formatting, no backticks, no explanations.
2. Extract the overall store/merchant name.
3. Extract the date of the transaction (format as YYYY-MM-DD if possible, otherwise use the exact date string).
4. Extract the total amount of the receipt as a number. Remove any currency symbols. Only output the final amount paid after all discounts.
5. Extract each individual line item purchased. 
   - CRITICAL: DO NOT include discounts, vouchers, coupons, or subtotal lines as items. ONLY include actual physical items/services purchased.
   - IMPORTANT: If a discount or voucher is applied, you MUST subtract the discount amount from the price of the relevant item(s). The sum of all item "amount"s MUST exactly equal the final "total" amount paid.
   - For each item, provide a "title" (e.g., "Latte", "Printer Paper").
   - For each item, provide the "amount" (price).
   - For each item, intelligently assign a "category". You MUST choose exactly ONE from this list: "food", "drink", "transportation", "shopping", "entertainment", "education", "bills", "health", "subscriptions", "other". Use exact lowercase strings only.
6. Provide a "confidence" score between 0.0 and 1.0 representing how legible the receipt was.

EXPECTED JSON SCHEMA:
{
  "store": "string (or empty string if not found)",
  "date": "string (YYYY-MM-DD) (or empty string if not found)",
  "total": number (or 0 if not found),
  "items": [
    {
      "title": "string",
      "amount": number,
      "category": "string (must be from the allowed list)",
      "notes": "string (optional details)"
    }
  ],
  "confidence": number
}`;

export async function parseReceiptWithAI(
  base64Data: string,
  mimeType: string
): Promise<ParsedReceipt> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType: mimeType,
          },
        },
        "Extract the details from this receipt.",
      ],
      config: {
        systemInstruction: RECEIPT_SYSTEM_PROMPT,
        temperature: 0.1, // Low temp for more deterministic parsing
        responseMimeType: "application/json",
      },
    });

    const responseText = response.text;

    if (!responseText) {
      throw new Error("Empty response from AI");
    }

    const parsedData = JSON.parse(responseText) as ParsedReceipt;

    // Basic validation
    if (!Array.isArray(parsedData.items)) {
      parsedData.items = [];
    }
    
    // Ensure numbers are actually numbers
    parsedData.total = Number(parsedData.total) || 0;
    parsedData.items = parsedData.items.map(item => ({
      ...item,
      amount: Number(item.amount) || 0
    }));

    return parsedData;
  } catch (error: unknown) {
    console.error("AI Receipt Parsing Error:", error);
    
    if (error instanceof Error) {
      throw new Error(error.message);
    }
    throw new Error("Failed to parse receipt using AI. The image may be blurry or unreadable.");
  }
}

export async function parseReceiptBuffer(
  base64Data: string,
  mimeType: string
): Promise<ExtractedBookkeepingResult> {
  const cleanBase64 = stripBase64DataUrlPrefix(base64Data);
  if (!cleanBase64) {
    throw new Error("Receipt file data is empty.");
  }

  const normalizedMime = normalizeMimeType(mimeType);
  if (!normalizedMime) {
    throw new Error("Receipt MIME type is required.");
  }

  const client = getAIClient();
  const currentDate = getTodayDateString();

  try {
    const response = await client.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          inlineData: {
            data: cleanBase64,
            mimeType: normalizedMime,
          },
        },
        getReceiptLineItemPrompt(currentDate),
      ],
      config: {
        systemInstruction: RECEIPT_LINE_ITEM_SYSTEM_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("Empty response from AI while parsing receipt.");
    }

    const parsed = safeParseAIJson<Record<string, unknown>>(responseText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid JSON structure returned by AI for receipt.");
    }

    return normalizeBookkeepingResult(parsed, {
      channel: "WA_RECEIPT",
      defaultDate: currentDate,
      forceExpense: true,
      allowedAccountingGroups: RECEIPT_ALLOWED_GROUPS,
      filterNonItemReceiptLines: true,
    });
  } catch (error: unknown) {
    console.error("AI Multimodal Receipt Parsing Error:", error);

    if (error instanceof Error) {
      throw new Error(error.message);
    }
    throw new Error(
      "Failed to parse receipt buffer using AI. The image or PDF may be blurry or unreadable."
    );
  }
}
