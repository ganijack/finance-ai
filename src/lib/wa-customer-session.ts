import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const STORE_SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour sticky store session
export const PENDING_PRODUCT_TTL_MS = 15 * 60 * 1000; // 15 min quantity selection window
export const MIN_ORDER_QUANTITY = 1;
export const MAX_ORDER_QUANTITY = 999;

const SESSION_PROVIDER = "WA_CUSTOMER_SESSION";

export interface CustomerWaSession {
  merchantId: string;
  storeExpiresAt: string;
  pendingProductId: string | null;
  pendingQuantity: number | null;
  pendingProductExpiresAt: string | null;
}

function buildSessionKey(customerPhone: string): string {
  return `wa_session:${customerPhone}`;
}

function clampQuantity(qty: number): number {
  if (!Number.isFinite(qty)) return MIN_ORDER_QUANTITY;
  return Math.max(
    MIN_ORDER_QUANTITY,
    Math.min(MAX_ORDER_QUANTITY, Math.trunc(qty))
  );
}

function parseSessionPayload(raw: unknown): CustomerWaSession | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.merchantId !== "string" ||
    typeof obj.storeExpiresAt !== "string"
  ) {
    return null;
  }

  const rawQty =
    typeof obj.pendingQuantity === "number" && Number.isFinite(obj.pendingQuantity)
      ? clampQuantity(obj.pendingQuantity)
      : null;

  return {
    merchantId: obj.merchantId,
    storeExpiresAt: obj.storeExpiresAt,
    pendingProductId:
      typeof obj.pendingProductId === "string" ? obj.pendingProductId : null,
    pendingQuantity: rawQty,
    pendingProductExpiresAt:
      typeof obj.pendingProductExpiresAt === "string"
        ? obj.pendingProductExpiresAt
        : null,
  };
}

function isFutureTimestamp(iso: string | null | undefined, now: Date): boolean {
  if (!iso) return false;
  const parsed = new Date(iso);
  return !Number.isNaN(parsed.getTime()) && parsed.getTime() > now.getTime();
}

async function saveSession(
  customerPhone: string,
  session: CustomerWaSession,
  now = new Date()
): Promise<CustomerWaSession> {
  const key = buildSessionKey(customerPhone);
  await prisma.webhookEvent.upsert({
    where: { idempotencyKey: key },
    update: {
      provider: SESSION_PROVIDER,
      status: "ACTIVE",
      payload: session as unknown as Prisma.InputJsonValue,
      processedAt: now,
    },
    create: {
      provider: SESSION_PROVIDER,
      idempotencyKey: key,
      status: "ACTIVE",
      payload: session as unknown as Prisma.InputJsonValue,
      processedAt: now,
    },
  });
  return session;
}

/**
 * Returns the customer's active store session if it is still within the 1-hour TTL.
 * Automatically ignores expired pending product selections.
 */
export async function getCustomerWaSession(
  customerPhone: string,
  now = new Date()
): Promise<CustomerWaSession | null> {
  const row = await prisma.webhookEvent.findUnique({
    where: { idempotencyKey: buildSessionKey(customerPhone) },
    select: { payload: true },
  });

  const session = parseSessionPayload(row?.payload);
  if (!session) return null;

  if (!isFutureTimestamp(session.storeExpiresAt, now)) {
    return null;
  }

  const hasValidPendingProduct =
    Boolean(session.pendingProductId) &&
    isFutureTimestamp(session.pendingProductExpiresAt, now);

  return {
    merchantId: session.merchantId,
    storeExpiresAt: session.storeExpiresAt,
    pendingProductId: hasValidPendingProduct ? session.pendingProductId : null,
    pendingQuantity: hasValidPendingProduct
      ? session.pendingQuantity ?? MIN_ORDER_QUANTITY
      : null,
    pendingProductExpiresAt: hasValidPendingProduct
      ? session.pendingProductExpiresAt
      : null,
  };
}

/**
 * Starts or refreshes a 1-hour sticky store session for the customer (e.g. from `TOKO <code>`).
 */
export async function setActiveCustomerStore(
  customerPhone: string,
  merchantId: string,
  now = new Date()
): Promise<CustomerWaSession> {
  const session: CustomerWaSession = {
    merchantId,
    storeExpiresAt: new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString(),
    pendingProductId: null,
    pendingQuantity: null,
    pendingProductExpiresAt: null,
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Stores the selected product and current quantity while adjusting via -/+ buttons or manual integer input.
 * Preserves an existing active 1-hour window for the same store, or creates one if absent/expired.
 */
export async function setPendingProductForQuantity(
  customerPhone: string,
  merchantId: string,
  productId: string,
  quantity = MIN_ORDER_QUANTITY,
  now = new Date()
): Promise<CustomerWaSession> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const storeExpiresAt =
    existing && existing.merchantId === merchantId
      ? existing.storeExpiresAt
      : new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString();

  const session: CustomerWaSession = {
    merchantId,
    storeExpiresAt,
    pendingProductId: productId,
    pendingQuantity: clampQuantity(quantity),
    pendingProductExpiresAt: new Date(
      now.getTime() + PENDING_PRODUCT_TTL_MS
    ).toISOString(),
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Clears the pending quantity state while preserving the active 1-hour sticky store session.
 */
export async function clearPendingProduct(
  customerPhone: string,
  fallbackMerchantId?: string,
  now = new Date()
): Promise<void> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const merchantId = existing?.merchantId || fallbackMerchantId;
  if (!merchantId) return;

  const storeExpiresAt =
    existing && existing.merchantId === merchantId
      ? existing.storeExpiresAt
      : new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString();

  await saveSession(
    customerPhone,
    {
      merchantId,
      storeExpiresAt,
      pendingProductId: null,
      pendingQuantity: null,
      pendingProductExpiresAt: null,
    },
    now
  );
}

/**
 * Explicitly clears the customer's sticky store session (e.g. when typing "ganti toko").
 */
export async function clearCustomerStoreSession(
  customerPhone: string
): Promise<void> {
  await prisma.webhookEvent.deleteMany({
    where: { idempotencyKey: buildSessionKey(customerPhone) },
  });
}

/**
 * Parses numeric quantity messages typed directly by a customer (e.g. "2", "12", "3x", "qty 5").
 */
export function parseQuantityInput(text: string): {
  matched: boolean;
  quantity: number | null;
} {
  const trimmed = text.trim();
  if (!trimmed) {
    return { matched: false, quantity: null };
  }

  const directMatch = trimmed.match(
    /^(\d+)\s*(?:x|pcs|pc|buah|item|cup|gelas|porsi|botol|bungkus|box|pack|paket)?$/i
  );
  const prefixedMatch = trimmed.match(/^(?:qty|jumlah)\s*[:=]?\s*(\d+)$/i);
  const token = directMatch?.[1] ?? prefixedMatch?.[1];

  if (!token) {
    return { matched: false, quantity: null };
  }

  const parsed = Number.parseInt(token, 10);
  if (
    !Number.isInteger(parsed) ||
    parsed < MIN_ORDER_QUANTITY ||
    parsed > MAX_ORDER_QUANTITY
  ) {
    return { matched: true, quantity: null };
  }

  return { matched: true, quantity: parsed };
}
