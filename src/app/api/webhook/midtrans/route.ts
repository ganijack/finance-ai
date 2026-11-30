import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import { verifyMidtransSignature } from "@/lib/midtrans";
import {
  calculateMdrReconciliation,
  DEFAULT_MDR_RATES,
  formatRupiah,
} from "@/lib/mdr";
import { isPrismaUniqueViolation } from "@/lib/ai-bridge";
import {
  getTimezoneShortLabel,
  parseMidtransTimestamp,
  resolveUserTimezone,
} from "@/lib/timezone";

interface MidtransWebhookBody {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_status?: string;
  transaction_id?: string;
  payment_type?: string;
  fraud_status?: string;
  settlement_time?: string;
  [key: string]: unknown;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as MidtransWebhookBody;

    const orderId = String(body.order_id || "");
    const statusCode = String(body.status_code || "");
    const grossAmountRaw = String(body.gross_amount || "");
    const signatureKey = String(body.signature_key || "");
    const transactionStatus = String(body.transaction_status || "").toLowerCase();
    const fraudStatus = String(body.fraud_status || "").toLowerCase();

    if (!orderId || !statusCode || !grossAmountRaw || !signatureKey) {
      return NextResponse.json(
        { error: "Missing required Midtrans fields" },
        { status: 400 }
      );
    }

    if (
      !verifyMidtransSignature(orderId, statusCode, grossAmountRaw, signatureKey)
    ) {
      return new NextResponse("Invalid signature", { status: 403 });
    }

    const isSettled =
      transactionStatus === "settlement" ||
      (transactionStatus === "capture" && fraudStatus !== "challenge");

    if (isSettled) {
      // Strict per-order settlement Idempotency Key (Helland, 2012)
      // Prevents duplicate income even on concurrent webhook retries or capture+settlement pairs
      const idempotencyKey = `midtrans:settle:${orderId}`;
      const paymentType = String(body.payment_type || "qris").toLowerCase();
      const grossAmount = Math.round(parseFloat(grossAmountRaw) || 0);

      try {
        const result = await prisma.$transaction(async (tx) => {
          // Unique constraint enforces atomic single-execution at PostgreSQL level
          await tx.webhookEvent.create({
            data: {
              provider: "MIDTRANS",
              idempotencyKey,
              orderId,
              status: "PROCESSED",
              payload: body as Prisma.InputJsonValue,
            },
          });

          const order = await tx.order.findUnique({
            where: { id: orderId },
            include: {
              items: {
                include: {
                  product: { select: { name: true } },
                },
              },
              user: {
                include: { settings: true },
              },
            },
          });

          if (!order) {
            return { kind: "not_found" as const };
          }

          if (order.status === "PAID") {
            return { kind: "already_paid" as const };
          }

          const rates = {
            qrisMdrRate:
              order.user.settings?.qrisMdrRate ?? DEFAULT_MDR_RATES.qrisMdrRate,
            ewalletMdrRate:
              order.user.settings?.ewalletMdrRate ??
              DEFAULT_MDR_RATES.ewalletMdrRate,
            vaFlatFee:
              order.user.settings?.vaFlatFee ?? DEFAULT_MDR_RATES.vaFlatFee,
          };

          const mdr = calculateMdrReconciliation({
            grossAmount: grossAmount > 0 ? grossAmount : order.totalAmount,
            paymentType,
            rates,
          });

          const safePaidAt = parseMidtransTimestamp(body.settlement_time);

          await tx.order.update({
            where: { id: orderId },
            data: {
              status: "PAID",
              paymentId: body.transaction_id
                ? String(body.transaction_id)
                : null,
              paymentType: mdr.paymentType,
              mdrFee: mdr.mdrFee,
              netAmount: mdr.netBankPayout,
              paidAt: safePaidAt,
            },
          });

          const shortCode = orderId.slice(-8);
          const currency = order.user.settings?.currency || "IDR";

          // Ledger Entry #1: Gross Sales Income
          await tx.expense.create({
            data: {
              userId: order.userId,
              orderId: order.id,
              title: `Penjualan WA #${shortCode}`,
              amount: mdr.grossAmount,
              currency,
              category: "other",
              date: safePaidAt,
              notes: `Pembayaran ${mdr.paymentType.toUpperCase()} terverifikasi Midtrans (${body.transaction_id || shortCode})`,
              source: "WA_COMMERCE",
              type: "INCOME",
              entityType: "BUSINESS",
              accountingGroup: "SALES",
            },
          });

          // Ledger Entry #2: Automated Gross-to-Net MDR Fee Expense
          if (mdr.mdrFee > 0) {
            await tx.expense.create({
              data: {
                userId: order.userId,
                orderId: order.id,
                title: `Biaya MDR ${mdr.rateLabel} (#${shortCode})`,
                amount: mdr.mdrFee,
                currency,
                category: "bills",
                date: safePaidAt,
                notes: `Rekonsiliasi MDR otomatis. Gross: ${formatRupiah(mdr.grossAmount)} | Net Bank Payout: ${formatRupiah(mdr.netBankPayout)}`,
                source: "MIDTRANS_MDR",
                type: "EXPENSE",
                entityType: "BUSINESS",
                accountingGroup: "MDR_FEE",
              },
            });
          }

          return {
            kind: "settled" as const,
            order,
            mdr,
            paidAt: safePaidAt,
          };
        });

        if (result.kind === "settled") {
          const { order, mdr, paidAt } = result;
          const shortCode = order.id.slice(-8);
          const shopName =
            order.user.businessName || order.user.name || "FinanceAI Store";
          const itemLines =
            order.items.length > 0
              ? order.items
                  .map(
                    (it) =>
                      `• ${it.product.name} x${it.quantity} (${formatRupiah(it.price * it.quantity)})`
                  )
                  .join("\n")
              : `• ${order.customerName || `Pesanan #${shortCode}`}`;
          const merchantTz = resolveUserTimezone(order.user.settings?.timezone);
          const merchantTzLabel = getTimezoneShortLabel(merchantTz);
          const paidTimeLabel = paidAt.toLocaleString("id-ID", {
            timeZone: merchantTz,
            dateStyle: "medium",
            timeStyle: "short",
          });

          // 1. Verified digital receipt to Customer
          const customerHeaderLines = [
            `✅ *STRUK PEMBAYARAN TERVERIFIKASI*`,
            `Toko: *${shopName}*`,
            `Kode Order: #${shortCode}`,
          ];
          if (order.customerName) {
            customerHeaderLines.push(`Pelanggan: *${order.customerName}*`);
          }
          if (order.tableNumber) {
            customerHeaderLines.push(`Meja: *${order.tableNumber}*`);
          }
          customerHeaderLines.push(
            `Metode: ${mdr.paymentType.toUpperCase()}`,
            `Waktu Lunas: ${paidTimeLabel} ${merchantTzLabel}`
          );

          await sendWhatsAppMessage(
            order.customerPhone,
            [
              ...customerHeaderLines,
              "",
              itemLines,
              "",
              `*Total Dibayar: ${formatRupiah(mdr.grossAmount)}*`,
              `Status: *LUNAS*`,
              "",
              `Terima kasih telah berbelanja di ${shopName}!`,
            ].join("\n")
          );

          // 2. Automated Gross-to-Net settlement notice to Merchant
          if (order.user.whatsappPhone) {
            const merchantCustomerLabel = order.customerName
              ? `${order.customerName} (+${order.customerPhone})`
              : `+${order.customerPhone}`;
            const merchantHeaderLines = [
              `💰 *Pembayaran Masuk & Tercatat Otomatis (#${shortCode})*`,
              `Pelanggan: ${merchantCustomerLabel}`,
            ];
            if (order.tableNumber) {
              merchantHeaderLines.push(`Meja: *${order.tableNumber}*`);
            }
            merchantHeaderLines.push(`Metode: ${mdr.rateLabel}`);

            await sendWhatsAppMessage(
              order.user.whatsappPhone,
              [
                ...merchantHeaderLines,
                "",
                `*Item Dibeli:*`,
                itemLines,
                "",
                `*Rincian Pembayaran:*`,
                `• Penjualan Kotor (Gross): +${formatRupiah(mdr.grossAmount)}`,
                `• Biaya MDR Gateway: -${formatRupiah(mdr.mdrFee)}`,
                `• *Net Bank Payout: ${formatRupiah(mdr.netBankPayout)}*`,
                "",
                `Keduanya sudah otomatis masuk ke buku kas FinanceAI.`,
              ].join("\n")
            );
          }

          return NextResponse.json(
            {
              status: "settled",
              idempotencyKey,
              orderId: order.id,
              grossAmount: mdr.grossAmount,
              mdrFee: mdr.mdrFee,
              netBankPayout: mdr.netBankPayout,
            },
            { status: 200 }
          );
        }

        return NextResponse.json(
          { status: result.kind, orderId },
          { status: 200 }
        );
      } catch (error) {
        if (isPrismaUniqueViolation(error)) {
          return NextResponse.json(
            { status: "duplicate_ignored", idempotencyKey, orderId },
            { status: 200 }
          );
        }
        throw error;
      }
    }

    if (
      transactionStatus === "cancel" ||
      transactionStatus === "expire" ||
      transactionStatus === "deny"
    ) {
      const cancelKey = `midtrans:cancel:${orderId}`;
      try {
        const canceledOrder = await prisma.$transaction(async (tx) => {
          await tx.webhookEvent.create({
            data: {
              provider: "MIDTRANS",
              idempotencyKey: cancelKey,
              orderId,
              status: "PROCESSED",
              payload: body as Prisma.InputJsonValue,
            },
          });

          const order = await tx.order.findUnique({
            where: { id: orderId },
            include: {
              items: {
                include: {
                  product: { select: { name: true } },
                },
              },
            },
          });

          if (!order || order.status !== "PENDING") {
            return null;
          }

          await tx.order.update({
            where: { id: orderId },
            data: { status: "CANCELED" },
          });

          return order;
        });

        if (canceledOrder) {
          const productNames =
            canceledOrder.items.length > 0
              ? canceledOrder.items
                  .map((item) => `${item.product.name} x${item.quantity}`)
                  .join(", ")
              : canceledOrder.customerName || `Pesanan #${orderId.slice(-8)}`;

          await sendWhatsAppMessage(
            canceledOrder.customerPhone,
            `❌ Pesanan *${productNames}* (kode #${orderId.slice(-8)}) dibatalkan (${transactionStatus}).\n\nSilakan pesan kembali jika masih berminat. Terima kasih!`
          );
        }
      } catch (error) {
        if (isPrismaUniqueViolation(error)) {
          return NextResponse.json(
            { status: "duplicate_ignored", idempotencyKey: cancelKey, orderId },
            { status: 200 }
          );
        }
        throw error;
      }
    }

    return NextResponse.json({ status: "ok", orderId }, { status: 200 });
  } catch (error) {
    console.error("Error processing Midtrans webhook:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
