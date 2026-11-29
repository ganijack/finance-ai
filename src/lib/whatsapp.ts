import crypto from "crypto";
import type { WhatsAppReplyButton } from "@/types/contracts";

const GRAPH_API_VERSION = "v19.0";

export interface DownloadedWhatsAppMedia {
  base64: string;
  mimeType: string;
  sizeBytes: number;
}

export function normalizePhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  return digits;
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

export async function sendWhatsAppMessage(to: string, message: string) {
  const config = getWhatsAppConfig();
  if (!config) return false;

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
          to: normalizePhoneNumber(to),
          type: "text",
          text: {
            preview_url: false,
            body: message,
          },
        }),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      console.error("Failed to send WA message:", data);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Error sending WA message:", error);
    return false;
  }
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
  const config = getWhatsAppConfig();
  if (!config) return false;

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
          to: normalizePhoneNumber(to),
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
        }),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      console.error("Failed to send WA interactive message:", data);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Error sending WA interactive message:", error);
    return false;
  }
}

export async function sendWhatsAppReplyButtons(
  to: string,
  bodyText: string,
  buttons: WhatsAppReplyButton[],
  headerText?: string,
  footerText = "FinanceAI Human-in-the-Loop"
) {
  const config = getWhatsAppConfig();
  if (!config) return false;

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
          to: normalizePhoneNumber(to),
          type: "interactive",
          interactive,
        }),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      console.error("Failed to send WA reply buttons:", data);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Error sending WA reply buttons:", error);
    return false;
  }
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
