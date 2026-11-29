import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { multimodalAIService } from "@/services/ai/multimodal-service";
import {
  resolveSupportedAudioMimeType,
  SUPPORTED_AUDIO_MIME_TYPES,
} from "@/services/ai/voice";

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB

function isAuthorizedByInternalKey(request: Request): boolean {
  const expectedKey =
    process.env.INTERNAL_API_KEY || process.env.CRON_SECRET || "";
  if (!expectedKey) return false;

  const providedKey = request.headers.get("x-internal-api-key") || "";
  return providedKey.length > 0 && providedKey === expectedKey;
}

function inferMimeTypeFromFilename(filename?: string): string {
  if (!filename) return "";
  const lower = filename.toLowerCase();
  if (lower.endsWith(".ogg") || lower.endsWith(".opus")) return "audio/ogg";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".mp4") || lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".webm")) return "audio/webm";
  if (lower.endsWith(".aac")) return "audio/aac";
  if (lower.endsWith(".flac")) return "audio/flac";
  return "";
}

export async function POST(request: Request) {
  try {
    const internalAuthorized = isAuthorizedByInternalKey(request);
    if (!internalAuthorized) {
      const supabase = await createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const contentType = (request.headers.get("content-type") || "").toLowerCase();
    let base64Audio = "";
    let rawMimeType = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const fileEntry = formData.get("file") ?? formData.get("audio");

      if (!(fileEntry instanceof File)) {
        return NextResponse.json(
          { error: 'Audio file is required in "file" or "audio" form field.' },
          { status: 400 }
        );
      }

      if (fileEntry.size === 0) {
        return NextResponse.json(
          { error: "Uploaded audio file is empty." },
          { status: 400 }
        );
      }

      if (fileEntry.size > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { error: "Audio file exceeds maximum size limit of 15 MB." },
          { status: 413 }
        );
      }

      const explicitMime = formData.get("mimeType");
      rawMimeType =
        (typeof explicitMime === "string" && explicitMime.trim()) ||
        fileEntry.type ||
        inferMimeTypeFromFilename(fileEntry.name);

      const arrayBuffer = await fileEntry.arrayBuffer();
      base64Audio = Buffer.from(arrayBuffer).toString("base64");
    } else if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        base64Audio?: unknown;
        audio?: unknown;
        mimeType?: unknown;
      };

      const audioValue =
        typeof body.base64Audio === "string"
          ? body.base64Audio
          : typeof body.audio === "string"
            ? body.audio
            : "";

      if (!audioValue.trim()) {
        return NextResponse.json(
          { error: 'JSON body must include non-empty "base64Audio" string.' },
          { status: 400 }
        );
      }

      // Extract MIME type from data URL prefix if caller omitted mimeType
      const dataUrlMatch = audioValue.trim().match(/^data:([^;]+);base64,/i);
      rawMimeType =
        (typeof body.mimeType === "string" && body.mimeType.trim()) ||
        (dataUrlMatch ? dataUrlMatch[1] : "");

      base64Audio = audioValue;

      const approxBytes = Math.ceil((base64Audio.length * 3) / 4);
      if (approxBytes > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { error: "Audio payload exceeds maximum size limit of 15 MB." },
          { status: 413 }
        );
      }
    } else {
      return NextResponse.json(
        {
          error:
            "Unsupported Content-Type. Use multipart/form-data or application/json.",
        },
        { status: 415 }
      );
    }

    const resolvedMimeType = resolveSupportedAudioMimeType(rawMimeType);
    if (!resolvedMimeType) {
      return NextResponse.json(
        {
          error: `Unsupported or missing audio MIME type "${rawMimeType}".`,
          supportedTypes: SUPPORTED_AUDIO_MIME_TYPES,
        },
        { status: 400 }
      );
    }

    const result = await multimodalAIService.parseVoiceNoteBuffer(
      base64Audio,
      resolvedMimeType
    );

    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error("[AI_VOICE_PARSE_ERROR]", error);
    const message =
      error instanceof Error
        ? error.message
        : "An unexpected error occurred while parsing the voice note.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
