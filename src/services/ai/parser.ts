import { ai, getAIClient, MODEL_NAME } from "./gemini";
import {
  getCasualChatPrompt,
  getExpensePrompt,
  getMerchantEditPrompt,
  MERCHANT_EDIT_SYSTEM_PROMPT,
  MULTIMODAL_BOOKKEEPING_SYSTEM_PROMPT,
  PARSE_EXPENSE_SYSTEM_PROMPT,
} from "./prompts";
import {
  computeGrandTotal,
  getTodayDateString,
  normalizeBookkeepingResult,
  safeParseAIJson,
} from "./normalizer";
import { format } from "date-fns";
import type {
  AccountingGroup,
  ExtractedBookkeepingResult,
} from "@/types/contracts";

export interface ParsedExpense {
  title: string;
  amount: number;
  category: string;
  date: string;
  notes: string;
  confidence: number;
}

const CHAT_ALLOWED_GROUPS: readonly AccountingGroup[] = [
  "SALES",
  "COGS",
  "OPERATIONAL",
  "OTHER",
] as const;

export async function parseExpenseWithAI(text: string): Promise<ParsedExpense[]> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const currentDate = format(new Date(), "yyyy-MM-dd");
  const prompt = getExpensePrompt(text, currentDate);

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction: PARSE_EXPENSE_SYSTEM_PROMPT,
        temperature: 0.1, // Low temperature for more deterministic JSON output
        responseMimeType: "application/json",
      },
    });

    const responseText = response.text;
    
    if (!responseText) {
      throw new Error("Empty response from AI");
    }

    // Attempt to parse the JSON
    // responseMimeType: "application/json" guarantees a JSON string return
    const parsedData = JSON.parse(responseText) as ParsedExpense[];

    // Basic validation
    if (!Array.isArray(parsedData) || parsedData.length === 0) {
      throw new Error("Invalid JSON structure returned by AI: Expected an array of expenses");
    }

    return parsedData.map(expense => ({
      ...expense,
      notes: expense.notes || "",
    }));
  } catch (error: unknown) {
    console.error("AI Parsing Error:", error);
    
    // Surface the actual error message for better debugging
    if (error instanceof Error) {
      throw new Error(error.message);
    }
    throw new Error("Failed to parse expense using AI. Please try again or enter manually.");
  }
}

export async function parseCasualChat(
  text: string
): Promise<ExtractedBookkeepingResult> {
  const trimmedText = text.trim();
  if (!trimmedText) {
    throw new Error("Chat text input cannot be empty.");
  }

  const client = getAIClient();
  const currentDate = getTodayDateString();
  const prompt = getCasualChatPrompt(trimmedText, currentDate);

  try {
    const response = await client.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction: MULTIMODAL_BOOKKEEPING_SYSTEM_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("Empty response from AI while parsing casual chat.");
    }

    const parsed = safeParseAIJson<Record<string, unknown>>(responseText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid JSON structure returned by AI for casual chat.");
    }

    const normalized = normalizeBookkeepingResult(parsed, {
      channel: "WA_TEXT",
      defaultDate: currentDate,
      allowedAccountingGroups: CHAT_ALLOWED_GROUPS,
    });

    return {
      ...normalized,
      // Keep transcript undefined on text channel unless explicitly populated
      ...(normalized.transcript ? { transcript: normalized.transcript } : {}),
      grandTotal: computeGrandTotal(normalized.items),
    };
  } catch (error: unknown) {
    console.error("AI Casual Chat Parsing Error:", error);

    if (error instanceof Error) {
      throw new Error(error.message);
    }
    throw new Error(
      "Failed to parse casual chat message using AI. Please try again."
    );
  }
}

export async function applyMerchantEditInstruction(
  currentDraft: ExtractedBookkeepingResult,
  editInstruction: string
): Promise<ExtractedBookkeepingResult> {
  const trimmedInstruction = editInstruction.trim();
  if (!trimmedInstruction) {
    throw new Error("Edit instruction cannot be empty.");
  }

  const client = getAIClient();
  const currentDate = getTodayDateString();
  const draftJson = JSON.stringify(currentDraft, null, 2);
  const prompt = getMerchantEditPrompt(draftJson, trimmedInstruction, currentDate);

  try {
    const response = await client.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction: MERCHANT_EDIT_SYSTEM_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("Empty response from AI while applying edit instruction.");
    }

    const parsed = safeParseAIJson<Record<string, unknown>>(responseText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid JSON structure returned by AI after edit.");
    }

    const preserveStoreFallback =
      !("storeName" in parsed) && !("store" in parsed)
        ? currentDraft.storeName
        : undefined;

    const normalized = normalizeBookkeepingResult(parsed, {
      channel: currentDraft.channel,
      defaultDate: currentDraft.items[0]?.date || currentDate,
      fallbackStoreName: preserveStoreFallback,
      fallbackTranscript: currentDraft.transcript,
    });

    // Deterministic grandTotal recalculation in TypeScript (never trusting LLM math)
    return {
      ...normalized,
      channel: currentDraft.channel,
      grandTotal: computeGrandTotal(normalized.items),
    };
  } catch (error: unknown) {
    console.error("AI Merchant Edit Error:", error);

    if (error instanceof Error) {
      throw new Error(error.message);
    }
    throw new Error(
      "Failed to apply merchant edit instruction using AI. Please try again."
    );
  }
}
