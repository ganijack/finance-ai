import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  applyMerchantEditInstruction,
  parseCasualChat,
  parseExpenseWithAI,
} from "@/services/ai/parser";
import type { ExtractedBookkeepingResult } from "@/types/contracts";

function isAuthorizedByInternalKey(request: Request): boolean {
  const expectedKey =
    process.env.INTERNAL_API_KEY || process.env.CRON_SECRET || "";
  if (!expectedKey) return false;

  const providedKey = request.headers.get("x-internal-api-key") || "";
  return providedKey.length > 0 && providedKey === expectedKey;
}

export async function POST(request: Request) {
  try {
    // 1. Authenticate user (or allow internal testing key when configured)
    if (!isAuthorizedByInternalKey(request)) {
      const supabase = await createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401 }
        );
      }
    }

    // 2. Parse request body
    const body = (await request.json()) as {
      mode?: unknown;
      text?: unknown;
      currentDraft?: unknown;
      editInstruction?: unknown;
    };

    if (body.mode === "edit") {
      if (
        !body.currentDraft ||
        typeof body.currentDraft !== "object" ||
        !Array.isArray((body.currentDraft as ExtractedBookkeepingResult).items)
      ) {
        return NextResponse.json(
          { error: "Valid currentDraft object with items array is required." },
          { status: 400 }
        );
      }

      if (
        typeof body.editInstruction !== "string" ||
        !body.editInstruction.trim()
      ) {
        return NextResponse.json(
          { error: "editInstruction string is required." },
          { status: 400 }
        );
      }

      const updatedDraft = await applyMerchantEditInstruction(
        body.currentDraft as ExtractedBookkeepingResult,
        body.editInstruction
      );
      return NextResponse.json(updatedDraft);
    }

    if (!body.text || typeof body.text !== "string") {
      return NextResponse.json(
        { error: "Text input is required" },
        { status: 400 }
      );
    }

    if (body.mode === "casual") {
      const casualResult = await parseCasualChat(body.text);
      return NextResponse.json(casualResult);
    }

    // 3. Preserve legacy ParsedExpense[] contract for /ai web UI
    const parsedData = await parseExpenseWithAI(body.text);

    return NextResponse.json(parsedData);
  } catch (error: unknown) {
    console.error("[AI_PARSE_ERROR]", error);
    const errorMessage = error instanceof Error ? error.message : "Failed to process request";
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}
