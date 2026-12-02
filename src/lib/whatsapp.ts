import crypto from "crypto";
import type { WhatsAppReplyButton } from "@/types/contracts";

const GRAPH_API_VERSION = "v19.0";

export interface DownloadedWhatsAppMedia {
  base64: string;
  mimeType: string;
  sizeBytes: number;
}

export interface WhatsAppDeliveryResult {
  ok: boolean;
  deliveryMethod: "text" | "template" | "interactive" | "buttons";
  messageId?: string;
  errorCode?: number;
  errorSubcode?: number;
  errorMessage?: string;
  errorDetails?: string;
  isOutside24hWindow?: boolean;
}

interface MetaGraphErrorPayload {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    error_data?: {
      details?: string;
    };
  };
  messages?: { id?: string }[];
}

export function normalizePhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("8")) {
    return `62${digits}`;
  }
  return digits;
}

function sanitizeTemplateParameter(raw: string): string {
  // Meta template body variables disallow newlines, tabs, or 4+ consecutive spaces.
  const cleaned = raw
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{4,}/g, " ")
    .trim();
  return (cleaned || "-").slice(0, 512);
}

function isOutside24HourWindowError(
  code?: number,
  message?: string,
  details?: string
): boolean {
  if (code === 131047) return true;
  const combined = `${message || ""} ${details || ""}`;
  return /24\s*hour|re-?engagement|customer service window/i.test(combined);
}

function getWhatsAppConfig() {
  const token = process.env.WA_ACCESS_TOKEN;
  const phoneNumberId = process.env.WA_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    console.error("WhatsApp credentials are not configured");
    return null;
  }

  return { token, phoneNumberId };
}

async function postWhatsAppGraphPayload(
  to: string,
  payload: Record<string, unknown>,
  label: string,
  deliveryMethod: WhatsAppDeliveryResult["deliveryMethod"]
): Promise<WhatsAppDeliveryResult> {
  const config = getWhatsAppConfig();
  if (!config) {
    return {
      ok: false,
      deliveryMethod,
      errorMessage: "WhatsApp credentials are not configured",
    };
  }

  const recipient = normalizePhoneNumber(to);
  if (!recipient) {
    return {
      ok: false,
      deliveryMethod,
      errorMessage: "Nomor WhatsApp tujuan kosong atau tidak valid.",
    };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          ...payload,
        }),
      }
    );

    const data = (await res.json()) as MetaGraphErrorPayload;
    if (!res.ok) {
      const errorCode =
        typeof data?.error?.code === "number" ? data.error.code : undefined;
      const errorSubcode =
        typeof data?.error?.error_subcode === "number"
          ? data.error.error_subcode
          : undefined;
      const errorMessage = data?.error?.message || `HTTP ${res.status}`;
      const errorDetails = data?.error?.error_data?.details;
      const isOutside24hWindow = isOutside24HourWindowError(
        errorCode,
        errorMessage,
        errorDetails
      );

      console.error(`Failed to send ${label} to ${recipient}:`, data);
      return {
        ok: false,
        deliveryMethod,
        errorCode,
        errorSubcode,
        errorMessage,
        errorDetails,
        isOutside24hWindow,
      };
    }

    return {
      ok: true,
      deliveryMethod,
      messageId: data?.messages?.[0]?.id,
    };
  } catch (error) {
    console.error(`Error sending ${label} to ${recipient}:`, error);
    return {
      ok: false,
      deliveryMethod,
      errorMessage: error instanceof Error ? error.message : "Network error",
    };
  }
}

export async function sendWhatsAppMessageDetailed(
  to: string,
  message: string
): Promise<WhatsAppDeliveryResult> {
  return postWhatsAppGraphPayload(
    to,
    {
      type: "text",
      text: {
        preview_url: false,
        body: message,
      },
    },
    "WA message",
    "text"
  );
}

export async function sendWhatsAppTemplateMessage(params: {
  to: string;
  templateName: string;
  languageCode?: string;
  bodyParameters?: string[];
}): Promise<WhatsAppDeliveryResult> {
  const cleanTemplateName = params.templateName.trim();
  if (!cleanTemplateName) {
    return {
      ok: false,
      deliveryMethod: "template",
      errorMessage: "Nama template WhatsApp kosong.",
    };
  }

  const languageCode = (params.languageCode || "id").trim() || "id";
  const bodyParams = (params.bodyParameters || []).map((val) => ({
    type: "text" as const,
    text: sanitizeTemplateParameter(val),
  }));

  return postWhatsAppGraphPayload(
    params.to,
    {
      type: "template",
      template: {
        name: cleanTemplateName,
        language: { code: languageCode },
        ...(bodyParams.length > 0
          ? {
              components: [
                {
                  type: "body",
                  parameters: bodyParams,
                },
              ],
            }
          : {}),
      },
    },
    `WA template (${cleanTemplateName})`,
    "template"
  );
}

/**
 * Sends a notification to a merchant's WhatsApp. Attempts a free-form service
 * text message first (free within Meta's 24h Customer Service Window). If Meta
 * rejects delivery because the 24h window has closed (#131047) and a Utility
 * template is configured via env/params, automatically falls back to template
 * delivery so business-critical alerts still go through.
 */
export async function sendMerchantWhatsAppNotice(params: {
  to: string;
  textMessage: string;
  templateName?: string;
  templateLanguage?: string;
  templateBodyParameters?: string[];
}): Promise<WhatsAppDeliveryResult> {
  const textResult = await sendWhatsAppMessageDetailed(
    params.to,
    params.textMessage
  );
  if (textResult.ok) {
    return textResult;
  }

  const templateName = params.templateName?.trim();
  if (textResult.isOutside24hWindow && templateName) {
    const templateResult = await sendWhatsAppTemplateMessage({
      to: params.to,
      templateName,
      languageCode: params.templateLanguage || "id",
      bodyParameters: params.templateBodyParameters,
    });
    if (templateResult.ok) {
      return templateResult;
    }

    return {
      ...templateResult,
      isOutside24hWindow: true,
      errorMessage: `Pesan bebas ditolak (>24 jam) & fallback template "${templateName}" gagal: ${templateResult.errorMessage || "unknown error"}`,
    };
  }

  return textResult;
}

export async function sendWhatsAppMessage(to: string, message: string) {
  const result = await sendWhatsAppMessageDetailed(to, message);
  return result.ok;
}

export async function sendWhatsAppInteractiveMessage(
  to: string,
  bodyText: string,
  buttonText: string,
  sections: {
    title: string;
    rows: { id: string; title: string; description?: string }[];
  }[],
  headerText = "Menu UMKM"
) {
  // Meta Cloud API enforces strict character & row limits on interactive lists
  const sanitizedSections = sections.slice(0, 10).map((sec) => ({
    title: sec.title.trim().slice(0, 24),
    rows: sec.rows.slice(0, 10).map((row) => ({
      id: row.id.slice(0, 200),
      title: row.title.trim().slice(0, 24),
      ...(row.description
        ? { description: row.description.trim().slice(0, 72) }
        : {}),
    })),
  }));

  const result = await postWhatsAppGraphPayload(
    to,
    {
      type: "interactive",
      interactive: {
        type: "list",
        header: {
          type: "text",
          text: headerText.trim().slice(0, 60),
        },
        body: {
          text: bodyText.slice(0, 1024),
        },
        footer: {
          text: "Powered by FinanceAI",
        },
        action: {
          button: buttonText.trim().slice(0, 20),
          sections: sanitizedSections,
        },
      },
    },
    "WA interactive message",
    "interactive"
  );
  return result.ok;
}

export async function sendWhatsAppReplyButtons(
  to: string,
  bodyText: string,
  buttons: WhatsAppReplyButton[],
  headerText?: string,
  footerText = "FinanceAI Human-in-the-Loop"
) {
  // Meta Cloud API allows at most 3 reply buttons, 20 chars per title
  const sanitizedButtons = buttons.slice(0, 3).map((btn) => ({
    type: "reply" as const,
    reply: {
      id: btn.id.slice(0, 256),
      title: btn.title.trim().slice(0, 20),
    },
  }));

  const interactive: Record<string, unknown> = {
    type: "button",
    body: { text: bodyText.slice(0, 1024) },
    footer: { text: footerText.slice(0, 60) },
    action: { buttons: sanitizedButtons },
  };

  if (headerText) {
    interactive.header = {
      type: "text",
      text: headerText.slice(0, 60),
    };
  }

  const result = await postWhatsAppGraphPayload(
    to,
    {
      type: "interactive",
      interactive,
    },
    "WA reply buttons",
    "buttons"
  );
  return result.ok;
}

export async function downloadWhatsAppMedia(
  mediaId: string
): Promise<DownloadedWhatsAppMedia | null> {
  const config = getWhatsAppConfig();
  if (!config) return null;

  try {
    const metaRes = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${mediaId}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${config.token}`,
        },
      }
    );

    if (!metaRes.ok) {
      console.error(
        "Failed to fetch WA media metadata:",
        await metaRes.text()
      );
      return null;
    }

    const meta = (await metaRes.json()) as {
      url?: string;
      mime_type?: string;
    };

    if (!meta.url) {
      console.error("WA media metadata did not contain a download URL");
      return null;
    }

    const binaryRes = await fetch(meta.url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${config.token}`,
      },
    });

    if (!binaryRes.ok) {
      console.error(
        "Failed to download WA media binary:",
        binaryRes.status,
        binaryRes.statusText
      );
      return null;
    }

    const arrayBuffer = await binaryRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    return {
      base64: buffer.toString("base64"),
      mimeType: meta.mime_type || "application/octet-stream",
      sizeBytes: buffer.byteLength,
    };
  } catch (error) {
    console.error("Error downloading WA media:", error);
    return null;
  }
}

export async function markWhatsAppMessageAsRead(messageId: string) {
  const config = getWhatsAppConfig();
  if (!config || !messageId) return false;

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          status: "read",
          message_id: messageId,
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export function verifyWhatsAppWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const appSecret = process.env.WA_APP_SECRET;
  // Optional in local sandbox unless WA_APP_SECRET is configured
  if (!appSecret) {
    return true;
  }
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }

  const receivedSig = signatureHeader.slice("sha256=".length);
  const expectedSig = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const receivedBuf = Buffer.from(receivedSig, "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
