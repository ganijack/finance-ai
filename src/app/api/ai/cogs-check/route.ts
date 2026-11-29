import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { multimodalAIService } from "@/services/ai/multimodal-service";
import {
  getTodayDateString,
  normalizeExtractedItem,
} from "@/services/ai/normalizer";
import type { ExtractedTransactionItem } from "@/types/contracts";

function isAuthorizedByInternalKey(request: Request): boolean {
  const expectedKey =
    process.env.INTERNAL_API_KEY || process.env.CRON_SECRET || "";
  if (!expectedKey) return false;

  const providedKey = request.headers.get("x-internal-api-key") || "";
  return providedKey.length > 0 && providedKey === expectedKey;
}

export async function POST(request: Request) {
  try {
    const internalAuthorized = isAuthorizedByInternalKey(request);
    let authenticatedUserId: string | null = null;

    if (!internalAuthorized) {
      const supabase = await createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      authenticatedUserId = user.id;
    }

    const body = (await request.json()) as {
      userId?: unknown;
      items?: unknown;
      supplierName?: unknown;
      receiptId?: unknown;
    };

    const targetUserId =
      authenticatedUserId ??
      (typeof body.userId === "string" ? body.userId.trim() : "");

    if (!targetUserId) {
      return NextResponse.json(
        { error: "userId is required when calling with internal API key." },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: 'Request body must include a non-empty "items" array.' },
        { status: 400 }
      );
    }

    const today = getTodayDateString();
    const normalizedItems: ExtractedTransactionItem[] = body.items
      .filter(
        (entry): entry is Record<string, unknown> =>
          entry !== null && typeof entry === "object"
      )
      .map((entry) =>
        normalizeExtractedItem(entry, {
          defaultDate: today,
        })
      );

    if (normalizedItems.length === 0) {
      return NextResponse.json(
        { error: "No valid transaction items found in request payload." },
        { status: 400 }
      );
    }

    const supplierName =
      typeof body.supplierName === "string" && body.supplierName.trim()
        ? body.supplierName.trim()
        : undefined;
    const receiptId =
      typeof body.receiptId === "string" && body.receiptId.trim()
        ? body.receiptId.trim()
        : undefined;

    const alerts = await multimodalAIService.checkAndRecordCogsHikes(
      targetUserId,
      normalizedItems,
      supplierName,
      receiptId
    );

    const checkedCogsItems = normalizedItems.filter(
      (item) =>
        item.accountingGroup === "COGS" &&
        item.type !== "INCOME" &&
        item.unitPrice > 0
    ).length;

    return NextResponse.json({
      alerts,
      alertCount: alerts.length,
      checkedCogsItems,
    });
  } catch (error: unknown) {
    console.error("[AI_COGS_CHECK_ERROR]", error);
    const message =
      error instanceof Error
        ? error.message
        : "An unexpected error occurred while checking COGS price hikes.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
