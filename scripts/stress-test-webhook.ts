/**
 * PKM-KC RQ3 Empirical Benchmark: Midtrans Webhook Idempotency & MDR Reconciliation Stress Test.
 *
 * Usage:
 *   1. Start the Next.js server: `npm run dev`
 *   2. Run: `npx tsx scripts/stress-test-webhook.ts`
 *
 * Optional flags:
 *   --url=http://localhost:3000/api/webhook/midtrans
 *   --concurrency=10
 *   --amount=100000
 *   --payment-type=qris
 *   --keep   (keep test rows in DB after verification)
 */
import "dotenv/config";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

async function main() {
  const webhookUrl = parseArg(
    "url",
    "http://localhost:3000/api/webhook/midtrans"
  );
  const concurrency = Math.max(2, parseInt(parseArg("concurrency", "10"), 10));
  const grossAmount = Math.max(1000, parseInt(parseArg("amount", "100000"), 10));
  const paymentType = parseArg("payment-type", "qris");
  const keepRecords = process.argv.includes("--keep");

  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    throw new Error("MIDTRANS_SERVER_KEY is missing in .env");
  }

  const merchant = await prisma.user.findFirst({
    orderBy: { createdAt: "asc" },
    include: { settings: true },
  });

  if (!merchant) {
    throw new Error(
      "No user found in database. Create at least one user before running the stress test."
    );
  }

  const testOrder = await prisma.order.create({
    data: {
      userId: merchant.id,
      customerPhone: "6280000000000",
      customerName: "RQ3 Idempotency Stress Test",
      totalAmount: grossAmount,
      status: "PENDING",
    },
  });

  const statusCode = "200";
  const grossAmountStr = `${grossAmount}.00`;
  const transactionId = `tx-stress-${Date.now()}`;
  const signatureKey = crypto
    .createHash("sha512")
    .update(`${testOrder.id}${statusCode}${grossAmountStr}${serverKey}`)
    .digest("hex");

  const payload = {
    order_id: testOrder.id,
    status_code: statusCode,
    gross_amount: grossAmountStr,
    signature_key: signatureKey,
    transaction_status: "settlement",
    transaction_id: transactionId,
    payment_type: paymentType,
    fraud_status: "accept",
    settlement_time: new Date().toISOString(),
  };

  console.log(`\n=== FinanceAI RQ3 Webhook Idempotency Stress Test ===`);
  console.log(`Target URL   : ${webhookUrl}`);
  console.log(`Order ID     : ${testOrder.id}`);
  console.log(`Concurrency  : ${concurrency} simultaneous POST retries`);
  console.log(`Gross Amount : Rp ${grossAmount.toLocaleString("id-ID")} (${paymentType})\n`);

  const startedAt = Date.now();
  const responses = await Promise.all(
    Array.from({ length: concurrency }).map(async (_, idx) => {
      const reqStart = Date.now();
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { raw: text };
      }
      return {
        requestIndex: idx + 1,
        httpStatus: res.status,
        latencyMs: Date.now() - reqStart,
        body: parsed,
      };
    })
  );
  const totalElapsedMs = Date.now() - startedAt;

  // Verify database state
  const [updatedOrder, webhookEvents, ledgerEntries] = await Promise.all([
    prisma.order.findUnique({ where: { id: testOrder.id } }),
    prisma.webhookEvent.findMany({ where: { orderId: testOrder.id } }),
    prisma.expense.findMany({ where: { orderId: testOrder.id } }),
  ]);

  const incomeEntries = ledgerEntries.filter(
    (e) => e.type === "INCOME" && e.accountingGroup === "SALES"
  );
  const mdrEntries = ledgerEntries.filter(
    (e) => e.type === "EXPENSE" && e.accountingGroup === "MDR_FEE"
  );

  const settledResponses = responses.filter(
    (r) => r.body.status === "settled"
  ).length;
  const duplicateIgnoredResponses = responses.filter(
    (r) => r.body.status === "duplicate_ignored"
  ).length;

  const avgLatencyMs = Math.round(
    responses.reduce((sum, r) => sum + r.latencyMs, 0) / responses.length
  );

  const expectedNet =
    (updatedOrder?.totalAmount ?? 0) - (updatedOrder?.mdrFee ?? 0);
  const mdrMathAccurate =
    updatedOrder?.status === "PAID" &&
    updatedOrder.netAmount === expectedNet &&
    incomeEntries.length === 1 &&
    mdrEntries.length === (updatedOrder.mdrFee > 0 ? 1 : 0);

  const zeroDuplicatePass =
    webhookEvents.length === 1 &&
    incomeEntries.length === 1 &&
    mdrEntries.length <= 1;

  const report = {
    timestamp: new Date().toISOString(),
    config: { webhookUrl, concurrency, grossAmount, paymentType },
    timing: { totalElapsedMs, avgLatencyMs },
    httpBreakdown: {
      totalSent: concurrency,
      settledCount: settledResponses,
      duplicateIgnoredCount: duplicateIgnoredResponses,
      http200Count: responses.filter((r) => r.httpStatus === 200).length,
    },
    databaseVerification: {
      orderStatus: updatedOrder?.status,
      webhookEventRows: webhookEvents.length,
      salesIncomeRows: incomeEntries.length,
      mdrExpenseRows: mdrEntries.length,
      grossAmount: updatedOrder?.totalAmount,
      mdrFee: updatedOrder?.mdrFee,
      netAmount: updatedOrder?.netAmount,
      duplicationRatePercent:
        incomeEntries.length > 1
          ? Number((((incomeEntries.length - 1) / concurrency) * 100).toFixed(2))
          : 0,
    },
    verdict: {
      zeroDuplicatePass,
      mdrMathAccurate,
      overallPass: zeroDuplicatePass && mdrMathAccurate,
    },
  };

  console.table([
    {
      Sent: concurrency,
      Settled: settledResponses,
      DuplicateIgnored: duplicateIgnoredResponses,
      WebhookEventsInDB: webhookEvents.length,
      IncomeRowsInDB: incomeEntries.length,
      MdrRowsInDB: mdrEntries.length,
      AvgLatencyMs: avgLatencyMs,
      PASS: report.verdict.overallPass ? "PASS" : "FAIL",
    },
  ]);

  const outPath = path.join(
    process.cwd(),
    "scripts",
    "webhook-stress-results.json"
  );
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
  console.log(`Saved empirical report -> ${outPath}`);

  if (!keepRecords) {
    await prisma.expense.deleteMany({ where: { orderId: testOrder.id } });
    await prisma.webhookEvent.deleteMany({ where: { orderId: testOrder.id } });
    await prisma.order.delete({ where: { id: testOrder.id } });
    console.log("Cleaned up temporary stress-test records from database.");
  }

  if (!report.verdict.overallPass) {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error("Stress test failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
