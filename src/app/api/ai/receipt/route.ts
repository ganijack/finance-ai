import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseReceiptBuffer, parseReceiptWithAI } from "@/services/ai/receipt";
import { normalizeMimeType } from "@/services/ai/normalizer";

const VALID_RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

function isAuthorizedByInternalKey(request: Request): boolean {
  const expectedKey =
    process.env.INTERNAL_API_KEY || process.env.CRON_SECRET || "";
  if (!expectedKey) return false;

  const providedKey = request.headers.get("x-internal-api-key") || "";
  return providedKey.length > 0 && providedKey === expectedKey;
}

export async function POST(req: Request) {
  try {
    if (!isAuthorizedByInternalKey(req)) {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const url = new URL(req.url);
    const mode = url.searchParams.get("mode");
    const contentType = (req.headers.get("content-type") || "").toLowerCase();

    // Support JSON base64 payload for multimodal line-item testing
    if (contentType.includes("application/json")) {
      const body = (await req.json()) as {
        base64Data?: unknown;
        mimeType?: unknown;
      };

      if (typeof body.base64Data !== "string" || !body.base64Data.trim()) {
        return NextResponse.json(
          { error: 'JSON body must include non-empty "base64Data".' },
          { status: 400 }
        );
      }

      const rawMime =
        typeof body.mimeType === "string" ? normalizeMimeType(body.mimeType) : "";
      if (!VALID_RECEIPT_TYPES.includes(rawMime)) {
        return NextResponse.json(
          { error: "Unsupported file type. Use JPG, PNG, WEBP, or PDF." },
          { status: 400 }
        );
      }

      const result = await parseReceiptBuffer(body.base64Data, rawMime);
      return NextResponse.json(result);
    }

    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Check file type
    const normalizedType = normalizeMimeType(file.type);
    if (!VALID_RECEIPT_TYPES.includes(normalizedType)) {
      return NextResponse.json(
        { error: "Unsupported file type. Use JPG, PNG, WEBP, or PDF." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");

    if (mode === "multimodal") {
      const parsedMultimodal = await parseReceiptBuffer(base64Data, normalizedType);
      return NextResponse.json(parsedMultimodal);
    }

    // Preserve legacy ParsedReceipt contract for /receipts/scan web UI
    const parsedData = await parseReceiptWithAI(base64Data, normalizedType);

    return NextResponse.json(parsedData);
  } catch (error: unknown) {
    console.error("[RECEIPT_PARSE_ERROR]", error);
    
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    
    return NextResponse.json(
      { error: "An unexpected error occurred while parsing the receipt." },
      { status: 500 }
    );
  }
}
