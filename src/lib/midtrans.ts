import crypto from "crypto";

export interface MidtransCustomerDetails {
  first_name: string;
  phone: string;
}

export interface MidtransItemDetail {
  id: string;
  price: number;
  quantity: number;
  name: string;
}

export interface MidtransPaymentOptions {
  expiryMinutes?: number;
  enabledPayments?: string[];
}

export const DEFAULT_ENABLED_PAYMENTS = [
  "other_qris",
  "gopay",
  "shopeepay",
  "bca_va",
  "bni_va",
  "bri_va",
  "permata_va",
  "echannel",
];

export async function generateMidtransPayment(
  orderId: string,
  grossAmount: number,
  customerDetails: MidtransCustomerDetails,
  itemDetails: MidtransItemDetail[],
  options?: MidtransPaymentOptions
): Promise<string | null> {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";

  if (!serverKey) {
    console.error("Midtrans credentials are not configured");
    return null;
  }

  const url = isProduction
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";

  const authString = Buffer.from(`${serverKey}:`).toString("base64");
  const payload: Record<string, unknown> = {
    transaction_details: {
      order_id: orderId,
      gross_amount: Math.round(grossAmount),
    },
    item_details: itemDetails.map((item) => ({
      ...item,
      price: Math.round(item.price),
      name: item.name.slice(0, 50), // Midtrans enforces 50-char max item name
    })),
    customer_details: customerDetails,
    expiry: {
      unit: "minutes",
      duration: options?.expiryMinutes ?? 30,
    },
  };

  if (options?.enabledPayments && options.enabledPayments.length > 0) {
    payload.enabled_payments = options.enabledPayments;
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Basic ${authString}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error("Failed to generate Midtrans transaction:", data);
      return null;
    }

    return data.redirect_url ?? null;
  } catch (error) {
    console.error("Error generating Midtrans transaction:", error);
    return null;
  }
}

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  signatureKey: string
): boolean {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey || !signatureKey) {
    return false;
  }

  const expectedHash = crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHash, "utf8");
  const receivedBuf = Buffer.from(signatureKey, "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
