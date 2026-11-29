import { getAIClient, MODEL_NAME } from "./gemini";
import {
  computeGrandTotal,
  getTodayDateString,
  normalizeBookkeepingResult,
  normalizeMimeType,
  safeParseAIJson,
  stripBase64DataUrlPrefix,
} from "./normalizer";
import {
  getVoiceBookkeepingPrompt,
  MULTIMODAL_BOOKKEEPING_SYSTEM_PROMPT,
} from "./prompts";
import type {
  AccountingGroup,
  ExtractedBookkeepingResult,
} from "@/types/contracts";

const VOICE_ALLOWED_GROUPS: readonly AccountingGroup[] = [
  "SALES",
  "COGS",
  "OPERATIONAL",
  "OTHER",
] as const;

const AUDIO_MIME_ALIASES: Record<string, string> = {
  "audio/ogg": "audio/ogg",
  "audio/opus": "audio/ogg",
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/mp4": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/aac": "audio/aac",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/webm": "audio/webm",
  "audio/flac": "audio/flac",
};

export const SUPPORTED_AUDIO_MIME_TYPES = Object.keys(AUDIO_MIME_ALIASES);

export function resolveSupportedAudioMimeType(mimeType: string): string | null {
  const baseMime = normalizeMimeType(mimeType);
  return AUDIO_MIME_ALIASES[baseMime] ?? null;
}

export async function parseVoiceNoteBuffer(
  base64Audio: string,
  mimeType: string
): Promise<ExtractedBookkeepingResult> {
  const cleanBase64 = stripBase64DataUrlPrefix(base64Audio);
  if (!cleanBase64) {
    throw new Error("Voice note audio data is empty.");
  }

  const resolvedMimeType = resolveSupportedAudioMimeType(mimeType);
  if (!resolvedMimeType) {
    throw new Error(
      `Unsupported audio MIME type: "${mimeType}". Supported types include audio/ogg, audio/mpeg, audio/mp4, audio/wav, and audio/webm.`
    );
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
            mimeType: resolvedMimeType,
          },
        },
        getVoiceBookkeepingPrompt(currentDate),
      ],
      config: {
        systemInstruction: MULTIMODAL_BOOKKEEPING_SYSTEM_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("Empty response from AI while processing voice note.");
    }

    const parsed = safeParseAIJson<Record<string, unknown>>(responseText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid JSON structure returned by AI for voice note.");
    }

    const normalized = normalizeBookkeepingResult(parsed, {
      channel: "WA_VOICE",
      defaultDate: currentDate,
      allowedAccountingGroups: VOICE_ALLOWED_GROUPS,
      fallbackTranscript: "",
    });

    return {
      ...normalized,
      transcript: normalized.transcript ?? "",
      grandTotal: computeGrandTotal(normalized.items),
    };
  } catch (error: unknown) {
    console.error("AI Voice Note Parsing Error:", error);

    if (error instanceof Error) {
      throw new Error(error.message);
    }
    throw new Error(
      "Failed to transcribe and parse voice note using AI. Please try speaking more clearly or type your transaction."
    );
  }
}
