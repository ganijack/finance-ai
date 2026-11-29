import { NextResponse } from "next/server";
import { handleWhatsAppMessage } from "@/lib/bot-handler";
import {
  markWhatsAppMessageAsRead,
  verifyWhatsAppWebhookSignature,
} from "@/lib/whatsapp";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  const verifyToken = process.env.WA_WEBHOOK_VERIFY_TOKEN;

  if (mode === "subscribe" && token === verifyToken) {
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-hub-signature-256");

    if (!verifyWhatsAppWebhookSignature(rawBody, signature)) {
      return new NextResponse("Invalid webhook signature", { status: 403 });
    }

    const body = JSON.parse(rawBody);

    if (body.object === "whatsapp_business_account" && Array.isArray(body.entry)) {
      for (const entry of body.entry) {
        if (!Array.isArray(entry.changes)) continue;

        for (const change of entry.changes) {
          const messages = change.value?.messages;
          if (!Array.isArray(messages)) continue;

          for (const message of messages) {
            if (message.id) {
              void markWhatsAppMessageAsRead(message.id);
            }
            try {
              await handleWhatsAppMessage(message);
            } catch (err) {
              console.error("Failed handling WA message:", message.id, err);
            }
          }
        }
      }
    }

    return new NextResponse("EVENT_RECEIVED", { status: 200 });
  } catch (error) {
    console.error("Error processing WA webhook:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
