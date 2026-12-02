import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import {
  sendMerchantWhatsAppNotice,
  type WhatsAppDeliveryResult,
} from "@/lib/whatsapp";
import { generateWeeklyAdvisorReport } from "@/services/ai/weekly-advisor";

function buildWeeklyDeliveryFailureReason(result: WhatsAppDeliveryResult): string {
  if (result.isOutside24hWindow) {
    return "WA > 24 jam (nomor merchant belum chat bot dalam 24 jam terakhir).";
  }
  if (result.errorCode) {
    return `Meta #${result.errorCode}: ${result.errorMessage || "pengiriman gagal"}`;
  }
  return result.errorMessage || "WhatsApp delivery failed";
}

function isAuthorizedCron(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;

  const authHeader = request.headers.get("authorization") || "";
  const expected = `Bearer ${cronSecret}`;

  const authBuf = Buffer.from(authHeader);
  const expectedBuf = Buffer.from(expected);
  if (authBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(authBuf, expectedBuf);
}

/**
 * POST /api/cron/weekly-advisor
 *
 * Dual-mode trigger:
 * 1. Automated Cron: `Authorization: Bearer <CRON_SECRET>` -> sends weekly
 *    reports to all users with `weeklyReportEnabled = true` and a configured
 *    `whatsappPhone`.
 * 2. Authenticated Merchant Session: generates and sends the logged-in user's
 *    weekly report to their registered `whatsappPhone`.
 */
export async function POST(request: NextRequest) {
  try {
    // Mode 1: Automated cron execution
    if (isAuthorizedCron(request)) {
      const eligibleUsers = await prisma.user.findMany({
        where: {
          whatsappPhone: { not: null },
          OR: [
            { settings: { is: { weeklyReportEnabled: true } } },
            { settings: { is: null } },
          ],
        },
        select: {
          id: true,
          whatsappPhone: true,
          businessName: true,
        },
      });

      const results: {
        userId: string;
        sent: boolean;
        error?: string;
      }[] = [];

      for (const merchant of eligibleUsers) {
        if (!merchant.whatsappPhone) continue;
        try {
          const report = await generateWeeklyAdvisorReport(merchant.id);
          const delivery = await sendMerchantWhatsAppNotice({
            to: merchant.whatsappPhone,
            textMessage: report.aiSummaryMarkdown,
            templateName: process.env.WA_MERCHANT_ADVISOR_TEMPLATE_NAME,
            templateLanguage:
              process.env.WA_MERCHANT_ADVISOR_TEMPLATE_LANG || "id",
            templateBodyParameters: [
              merchant.businessName || "Usaha Anda",
              report.statement.periodLabel,
              `Rp ${Math.round(report.statement.netProfit).toLocaleString("id-ID")}`,
            ],
          });

          const failureReason = delivery.ok
            ? undefined
            : buildWeeklyDeliveryFailureReason(delivery);

          await prisma.notification.create({
            data: {
              userId: merchant.id,
              title: delivery.ok
                ? "Ringkasan Mingguan Terkirim"
                : "Ringkasan Mingguan Siap (WA Tertunda)",
              message: delivery.ok
                ? `Ringkasan keuangan periode ${report.statement.periodLabel} telah dikirim ke WhatsApp.`
                : `Ringkasan periode ${report.statement.periodLabel} belum terkirim ke WA: ${failureReason}`,
              type: delivery.ok ? "INFO" : "WARNING",
            },
          });

          results.push({
            userId: merchant.id,
            sent: delivery.ok,
            error: failureReason,
          });
        } catch (err) {
          console.error(`Weekly advisor failed for user ${merchant.id}:`, err);
          results.push({
            userId: merchant.id,
            sent: false,
            error: err instanceof Error ? err.message : "Unknown error",
          });
        }
      }

      const sentCount = results.filter((r) => r.sent).length;
      return NextResponse.json({
        mode: "cron",
        totalEligible: eligibleUsers.length,
        sentCount,
        failedCount: results.length - sentCount,
        results,
      });
    }

    // Mode 2: Authenticated user click from Dashboard / Reports page
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        whatsappPhone: true,
        businessName: true,
      },
    });

    const report = await generateWeeklyAdvisorReport(user.id);

    if (!dbUser?.whatsappPhone) {
      return NextResponse.json(
        {
          error:
            "Nomor WhatsApp bisnis belum diatur. Silakan lengkapi nomor WhatsApp di halaman Pengaturan terlebih dahulu.",
          whatsappSent: false,
          report,
        },
        { status: 400 }
      );
    }

    const delivery = await sendMerchantWhatsAppNotice({
      to: dbUser.whatsappPhone,
      textMessage: report.aiSummaryMarkdown,
      templateName: process.env.WA_MERCHANT_ADVISOR_TEMPLATE_NAME,
      templateLanguage: process.env.WA_MERCHANT_ADVISOR_TEMPLATE_LANG || "id",
      templateBodyParameters: [
        dbUser.businessName || "Usaha Anda",
        report.statement.periodLabel,
        `Rp ${Math.round(report.statement.netProfit).toLocaleString("id-ID")}`,
      ],
    });

    const failureReason = delivery.ok
      ? undefined
      : buildWeeklyDeliveryFailureReason(delivery);

    await prisma.notification.create({
      data: {
        userId: user.id,
        title: delivery.ok
          ? "Ringkasan Mingguan Terkirim"
          : "Ringkasan Mingguan Siap (WA Gagal)",
        message: delivery.ok
          ? `Ringkasan keuangan periode ${report.statement.periodLabel} berhasil dikirim ke +${dbUser.whatsappPhone}.`
          : `Ringkasan periode ${report.statement.periodLabel} siap di laporan, tetapi pengiriman WA ke +${dbUser.whatsappPhone} gagal: ${failureReason}`,
        type: delivery.ok ? "SUCCESS" : "WARNING",
      },
    });

    return NextResponse.json({
      mode: "session",
      whatsappSent: delivery.ok,
      sentTo: dbUser.whatsappPhone,
      waErrorCode: delivery.errorCode ?? null,
      waOutside24h: delivery.isOutside24hWindow ?? false,
      report,
      message: delivery.ok
        ? `Ringkasan mingguan berhasil dikirim ke WhatsApp (+${dbUser.whatsappPhone}).`
        : `Ringkasan berhasil dibuat, tetapi pengiriman WhatsApp gagal: ${failureReason}`,
    });
  } catch (error) {
    console.error("Error in POST /api/cron/weekly-advisor:", error);
    return NextResponse.json(
      { error: "Gagal memproses ringkasan keuangan mingguan." },
      { status: 500 }
    );
  }
}
