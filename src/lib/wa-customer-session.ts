import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const STORE_SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour sticky store session
export const PENDING_PRODUCT_TTL_MS = 15 * 60 * 1000; // 15 min quantity input window
export const MIN_ORDER_QUANTITY = 1;
export const MAX_ORDER_QUANTITY = 999;

const SESSION_PROVIDER = "WA_CUSTOMER_SESSION";

export interface CustomerCartItem {
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface CustomerWaSession {
  merchantId: string;
  storeExpiresAt: string;
  cart: CustomerCartItem[];
  pendingProductId: string | null;
  pendingProductExpiresAt: string | null;
}

function buildSessionKey(customerPhone: string): string {
  return `wa_session:${customerPhone}`;
}

function sanitizeCartItems(raw: unknown): CustomerCartItem[] {
  if (!Array.isArray(raw)) return [];
  const items: CustomerCartItem[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    if (
      typeof obj.productId !== "string" ||
      typeof obj.name !== "string" ||
      typeof obj.unitPrice !== "number" ||
      !Number.isFinite(obj.unitPrice) ||
      typeof obj.quantity !== "number" ||
      !Number.isInteger(obj.quantity) ||
      obj.quantity < MIN_ORDER_QUANTITY ||
      obj.quantity > MAX_ORDER_QUANTITY
    ) {
      continue;
    }

    items.push({
      productId: obj.productId,
      name: obj.name,
      unitPrice: Math.round(obj.unitPrice),
      quantity: obj.quantity,
    });
  }

  return items;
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

  return {
    merchantId: obj.merchantId,
    storeExpiresAt: obj.storeExpiresAt,
    cart: sanitizeCartItems(obj.cart),
    pendingProductId:
      typeof obj.pendingProductId === "string" ? obj.pendingProductId : null,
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
 * Returns the customer's active store session & cart if still within the 1-hour TTL.
 * Automatically ignores expired pending product prompts while preserving valid cart items.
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
    cart: session.cart,
    pendingProductId: hasValidPendingProduct ? session.pendingProductId : null,
    pendingProductExpiresAt: hasValidPendingProduct
      ? session.pendingProductExpiresAt
      : null,
  };
}

/**
 * Starts or refreshes a 1-hour sticky store session (e.g. from `TOKO <code>` or store picker).
 * Preserves existing cart if staying in the same store; resets cart when switching stores.
 */
export async function setActiveCustomerStore(
  customerPhone: string,
  merchantId: string,
  now = new Date()
): Promise<CustomerWaSession> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const sameStore = existing?.merchantId === merchantId;

  const session: CustomerWaSession = {
    merchantId,
    storeExpiresAt: new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString(),
    cart: sameStore ? existing.cart : [],
    pendingProductId: null,
    pendingProductExpiresAt: null,
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Marks a product as awaiting integer quantity input from the customer.
 * Keeps existing cart items for the same store; resets cart if product belongs to a different store.
 */
export async function setPendingProductForQuantity(
  customerPhone: string,
  merchantId: string,
  productId: string,
  now = new Date()
): Promise<CustomerWaSession> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const sameStore = existing?.merchantId === merchantId;

  const session: CustomerWaSession = {
    merchantId,
    storeExpiresAt: sameStore
      ? existing.storeExpiresAt
      : new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString(),
    cart: sameStore ? existing.cart : [],
    pendingProductId: productId,
    pendingProductExpiresAt: new Date(
      now.getTime() + PENDING_PRODUCT_TTL_MS
    ).toISOString(),
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Adds or updates a cart item's integer quantity (or removes it when quantity === 0)
 * and clears `pendingProductId`, while preserving the 1-hour sticky store session.
 */
export async function upsertCustomerCartItem(
  customerPhone: string,
  merchantId: string,
  item: { productId: string; name: string; unitPrice: number; quantity: number },
  now = new Date()
): Promise<CustomerWaSession> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const sameStore = existing?.merchantId === merchantId;
  const currentCart = sameStore ? [...existing.cart] : [];

  const idx = currentCart.findIndex((c) => c.productId === item.productId);
  if (item.quantity <= 0) {
    if (idx !== -1) {
      currentCart.splice(idx, 1);
    }
  } else {
    const normalized: CustomerCartItem = {
      productId: item.productId,
      name: item.name,
      unitPrice: Math.round(item.unitPrice),
      quantity: item.quantity,
    };
    if (idx !== -1) {
      currentCart[idx] = normalized;
    } else {
      currentCart.push(normalized);
    }
  }

  const session: CustomerWaSession = {
    merchantId,
    storeExpiresAt: sameStore
      ? existing.storeExpiresAt
      : new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString(),
    cart: currentCart,
    pendingProductId: null,
    pendingProductExpiresAt: null,
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Replaces the full cart array (e.g. after removing an item by index or pruning inactive products)
 * while preserving the 1-hour sticky store session.
 */
export async function replaceCustomerCart(
  customerPhone: string,
  merchantId: string,
  cart: CustomerCartItem[],
  now = new Date()
): Promise<CustomerWaSession> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const sameStore = existing?.merchantId === merchantId;

  const session: CustomerWaSession = {
    merchantId,
    storeExpiresAt: sameStore
      ? existing.storeExpiresAt
      : new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString(),
    cart: sanitizeCartItems(cart),
    pendingProductId: null,
    pendingProductExpiresAt: null,
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Clears only `pendingProductId` while preserving both the cart and the 1-hour sticky store session.
 */
export async function clearPendingProduct(
  customerPhone: string,
  fallbackMerchantId?: string,
  now = new Date()
): Promise<CustomerWaSession | null> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const merchantId = existing?.merchantId || fallbackMerchantId;
  if (!merchantId) return null;

  const sameStore = existing?.merchantId === merchantId;
  const session: CustomerWaSession = {
    merchantId,
    storeExpiresAt: sameStore
      ? existing.storeExpiresAt
      : new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString(),
    cart: sameStore ? existing.cart : [],
    pendingProductId: null,
    pendingProductExpiresAt: null,
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Clears the customer's cart & pending item (after checkout or cancel) while keeping the 1-hour store session alive.
 */
export async function clearCustomerCart(
  customerPhone: string,
  fallbackMerchantId?: string,
  now = new Date()
): Promise<void> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const merchantId = existing?.merchantId || fallbackMerchantId;
  if (!merchantId) return;

  const sameStore = existing?.merchantId === merchantId;
  await saveSession(
    customerPhone,
    {
      merchantId,
      storeExpiresAt: sameStore
        ? existing.storeExpiresAt
        : new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString(),
      cart: [],
      pendingProductId: null,
      pendingProductExpiresAt: null,
    },
    now
  );
}

/**
 * Explicitly clears the customer's entire sticky store session & cart (e.g. when typing "ganti toko").
 */
export async function clearCustomerStoreSession(
  customerPhone: string
): Promise<void> {
  await prisma.webhookEvent.deleteMany({
    where: { idempotencyKey: buildSessionKey(customerPhone) },
  });
}

/**
 * Parses integer quantity messages typed directly by a customer (e.g. "2", "12", "3x", "qty 5", or "0").
 * Rejects decimals or negative numbers.
 */
export function parseIntegerQuantityInput(text: string): {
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
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_ORDER_QUANTITY) {
    return { matched: true, quantity: null };
  }

  return { matched: true, quantity: parsed };
}
