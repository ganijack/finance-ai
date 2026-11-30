import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const STORE_SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour sticky store session
export const REPEAT_ORDER_TABLE_TTL_MS = 60 * 60 * 1000; // 1 hour paid repeat-order table reuse window
export const PENDING_PRODUCT_TTL_MS = 15 * 60 * 1000; // 15 min quantity input window
export const MIN_ORDER_QUANTITY = 1;
export const MAX_ORDER_QUANTITY = 999;

const SESSION_PROVIDER = "WA_CUSTOMER_SESSION";

export type CustomerOnboardingStep =
  | "AWAITING_NAME"
  | "AWAITING_TABLE"
  | "READY";

export interface CustomerCartItem {
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface CustomerWaSession {
  merchantId: string;
  storeExpiresAt: string;
  onboardingStep: CustomerOnboardingStep;
  customerName: string | null;
  tableNumber: string | null;
  needsTableRecheck: boolean;
  cart: CustomerCartItem[];
  pendingProductId: string | null;
  pendingProductExpiresAt: string | null;
}

export interface RecentPaidOrderTable {
  orderId: string;
  tableNumber: string;
  customerName: string | null;
  paidAt: Date;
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

function parseOnboardingStep(raw: unknown): CustomerOnboardingStep {
  if (raw === "AWAITING_NAME" || raw === "AWAITING_TABLE" || raw === "READY") {
    return raw;
  }
  return "AWAITING_NAME";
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

  const customerName =
    typeof obj.customerName === "string" && obj.customerName.trim()
      ? obj.customerName.trim()
      : null;
  const tableNumber =
    typeof obj.tableNumber === "string" && obj.tableNumber.trim()
      ? obj.tableNumber.trim()
      : null;

  return {
    merchantId: obj.merchantId,
    storeExpiresAt: obj.storeExpiresAt,
    onboardingStep: parseOnboardingStep(obj.onboardingStep),
    customerName,
    tableNumber,
    needsTableRecheck: Boolean(obj.needsTableRecheck),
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
    onboardingStep: session.onboardingStep,
    customerName: session.customerName,
    tableNumber: session.tableNumber,
    needsTableRecheck: session.needsTableRecheck,
    cart: session.cart,
    pendingProductId: hasValidPendingProduct ? session.pendingProductId : null,
    pendingProductExpiresAt: hasValidPendingProduct
      ? session.pendingProductExpiresAt
      : null,
  };
}

/**
 * Updates onboarding state (name, table number, step) while preserving store session & cart.
 */
export async function updateCustomerOnboardingState(
  customerPhone: string,
  merchantId: string,
  state: {
    onboardingStep: CustomerOnboardingStep;
    customerName?: string | null;
    tableNumber?: string | null;
    needsTableRecheck?: boolean;
    resetCart?: boolean;
    refreshStoreExpiry?: boolean;
  },
  now = new Date()
): Promise<CustomerWaSession> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const sameStore = existing?.merchantId === merchantId;

  const storeExpiresAt =
    state.refreshStoreExpiry || !sameStore
      ? new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString()
      : existing.storeExpiresAt;

  const session: CustomerWaSession = {
    merchantId,
    storeExpiresAt,
    onboardingStep: state.onboardingStep,
    customerName:
      state.customerName !== undefined
        ? state.customerName
        : sameStore
        ? existing.customerName
        : null,
    tableNumber:
      state.tableNumber !== undefined
        ? state.tableNumber
        : sameStore
        ? existing.tableNumber
        : null,
    needsTableRecheck:
      state.needsTableRecheck !== undefined
        ? state.needsTableRecheck
        : sameStore
        ? existing.needsTableRecheck
        : false,
    cart: state.resetCart || !sameStore ? [] : existing.cart,
    pendingProductId: null,
    pendingProductExpiresAt: null,
  };

  return saveSession(customerPhone, session, now);
}

/**
 * Marks a product as awaiting integer quantity input from the customer.
 * Keeps existing cart items & onboarding data for the same store.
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
    onboardingStep: sameStore ? existing.onboardingStep : "READY",
    customerName: sameStore ? existing.customerName : null,
    tableNumber: sameStore ? existing.tableNumber : null,
    needsTableRecheck: sameStore ? existing.needsTableRecheck : false,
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
 * and clears `pendingProductId`, while preserving onboarding info & 1-hour sticky store session.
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
    onboardingStep: sameStore ? existing.onboardingStep : "READY",
    customerName: sameStore ? existing.customerName : null,
    tableNumber: sameStore ? existing.tableNumber : null,
    needsTableRecheck: sameStore ? existing.needsTableRecheck : false,
    cart: currentCart,
    pendingProductId: null,
    pendingProductExpiresAt: null,
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Replaces the full cart array while preserving onboarding data & 1-hour sticky store session.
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
    onboardingStep: sameStore ? existing.onboardingStep : "READY",
    customerName: sameStore ? existing.customerName : null,
    tableNumber: sameStore ? existing.tableNumber : null,
    needsTableRecheck: sameStore ? existing.needsTableRecheck : false,
    cart: sanitizeCartItems(cart),
    pendingProductId: null,
    pendingProductExpiresAt: null,
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Clears only `pendingProductId` while preserving onboarding state, cart, and 1-hour sticky store session.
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
    onboardingStep: sameStore ? existing.onboardingStep : "READY",
    customerName: sameStore ? existing.customerName : null,
    tableNumber: sameStore ? existing.tableNumber : null,
    needsTableRecheck: sameStore ? existing.needsTableRecheck : false,
    cart: sameStore ? existing.cart : [],
    pendingProductId: null,
    pendingProductExpiresAt: null,
  };
  return saveSession(customerPhone, session, now);
}

/**
 * Clears the customer's cart & pending item while keeping the 1-hour store session alive.
 * When `requireTableRecheck` is true (e.g. after checkout), clears `tableNumber` so the
 * next ordering session re-evaluates the 1-hour PAID repeat-order table rule.
 */
export async function clearCustomerCart(
  customerPhone: string,
  fallbackMerchantId?: string,
  options?: { requireTableRecheck?: boolean },
  now = new Date()
): Promise<void> {
  const existing = await getCustomerWaSession(customerPhone, now);
  const merchantId = existing?.merchantId || fallbackMerchantId;
  if (!merchantId) return;

  const sameStore = existing?.merchantId === merchantId;
  const requireRecheck = Boolean(options?.requireTableRecheck);

  await saveSession(
    customerPhone,
    {
      merchantId,
      storeExpiresAt: sameStore
        ? existing.storeExpiresAt
        : new Date(now.getTime() + STORE_SESSION_TTL_MS).toISOString(),
      onboardingStep: sameStore ? existing.onboardingStep : "READY",
      customerName: sameStore ? existing.customerName : null,
      tableNumber: requireRecheck
        ? null
        : sameStore
        ? existing.tableNumber
        : null,
      needsTableRecheck: requireRecheck
        ? true
        : sameStore
        ? existing.needsTableRecheck
        : false,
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
 * Checks whether the customer has a PAID order with a recorded `nomor_meja`
 * at this merchant within the last 1 hour (Repeat Order condition).
 */
export async function findRecentPaidOrderTable(
  merchantId: string,
  customerPhone: string,
  now = new Date()
): Promise<RecentPaidOrderTable | null> {
  const oneHourAgo = new Date(now.getTime() - REPEAT_ORDER_TABLE_TTL_MS);

  const recentPaid = await prisma.order.findFirst({
    where: {
      userId: merchantId,
      customerPhone,
      status: "PAID",
      tableNumber: { not: null },
      OR: [
        { paidAt: { gte: oneHourAgo } },
        { paidAt: null, updatedAt: { gte: oneHourAgo } },
      ],
    },
    orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      tableNumber: true,
      customerName: true,
      paidAt: true,
      updatedAt: true,
    },
  });

  const cleanedTable = recentPaid?.tableNumber?.trim();
  if (!recentPaid || !cleanedTable) {
    return null;
  }

  return {
    orderId: recentPaid.id,
    tableNumber: cleanedTable,
    customerName: recentPaid.customerName,
    paidAt: recentPaid.paidAt ?? recentPaid.updatedAt,
  };
}

/**
 * Persists or updates a Customer record (`nomor_hp`, `nama`, optional `nomor_meja`) per merchant.
 */
export async function upsertMerchantCustomer(
  merchantId: string,
  customerPhone: string,
  data: { name: string; tableNumber?: string | null }
) {
  const cleanName = data.name.trim().slice(0, 60);
  const cleanTable =
    data.tableNumber !== undefined
      ? data.tableNumber?.trim().slice(0, 20) || null
      : undefined;

  return prisma.customer.upsert({
    where: {
      userId_phone: {
        userId: merchantId,
        phone: customerPhone,
      },
    },
    update: {
      name: cleanName,
      ...(cleanTable !== undefined ? { tableNumber: cleanTable } : {}),
    },
    create: {
      userId: merchantId,
      phone: customerPhone,
      name: cleanName,
      tableNumber: cleanTable ?? null,
    },
  });
}

/**
 * Validates & normalizes customer name input during onboarding.
 */
export function parseCustomerNameInput(raw: string): {
  valid: boolean;
  name: string | null;
} {
  let cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) {
    return { valid: false, name: null };
  }

  // Allow natural introductions like "Nama saya Budi" or "Saya Siti"
  cleaned = cleaned
    .replace(/^(?:nama\s+saya|nama\s*[:=]|saya)\s+/i, "")
    .trim();

  if (cleaned.length < 2 || cleaned.length > 60) {
    return { valid: false, name: null };
  }

  // Must contain at least one alphabetic character
  if (!/[a-zA-Z\u00C0-\u024F]/.test(cleaned)) {
    return { valid: false, name: null };
  }

  return { valid: true, name: cleaned };
}

/**
 * Validates & normalizes table number input (e.g. "5", "Meja 5", "A2", "VIP 1").
 */
export function parseTableNumberInput(raw: string): {
  valid: boolean;
  tableNumber: string | null;
} {
  let cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) {
    return { valid: false, tableNumber: null };
  }

  cleaned = cleaned
    .replace(/^(?:no\.?\s*meja|nomor\s*meja|meja|table|no\.?)\s*[:=#-]?\s*/i, "")
    .replace(/^#/, "")
    .trim();

  if (!cleaned || cleaned.length > 20) {
    return { valid: false, tableNumber: null };
  }

  if (!/^[a-zA-Z0-9][a-zA-Z0-9\s-]{0,19}$/.test(cleaned)) {
    return { valid: false, tableNumber: null };
  }

  return { valid: true, tableNumber: cleaned };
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
