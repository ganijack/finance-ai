import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { getDetailedFinancialReport } from "@/services/ledger";
import {
  getLocalDayBoundary,
  resolveUserTimezone,
  toLocalDateKey,
} from "@/lib/timezone";
import type { EntityType } from "@/types/contracts";

function parseDateParam(
  raw: string | null,
  boundary: "start" | "end",
  timezone: string
): Date | null {
  if (!raw) return null;

  // Date-only format YYYY-MM-DD: normalize to full inclusive local-day boundary
  const localBoundary = getLocalDayBoundary(raw, boundary, timezone);
  if (localBoundary) return localBoundary;

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function parseEntityType(raw: string | null): EntityType | "ALL" {
  const normalized = (raw || "BUSINESS").toUpperCase();
  if (normalized === "BUSINESS" || normalized === "PERSONAL" || normalized === "ALL") {
    return normalized;
  }
  return "BUSINESS";
}

/**
 * GET /api/reports?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&entityType=BUSINESS|PERSONAL|ALL
 */
export async function GET(request: NextRequest) {
  try {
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
        businessName: true,
        name: true,
        email: true,
        whatsappPhone: true,
        settings: { select: { timezone: true } },
      },
    });

    const userTimezone = resolveUserTimezone(dbUser?.settings?.timezone);

    const { searchParams } = new URL(request.url);
    const todayKey = toLocalDateKey(new Date(), userTimezone);
    const monthStartKey = `${todayKey.slice(0, 7)}-01`;
    const defaultStart = getLocalDayBoundary(monthStartKey, "start", userTimezone)!;
    const defaultEnd = getLocalDayBoundary(todayKey, "end", userTimezone)!;

    const startParam = searchParams.get("startDate");
    const endParam = searchParams.get("endDate");
    const startDate = startParam
      ? parseDateParam(startParam, "start", userTimezone)
      : defaultStart;
    const endDate = endParam
      ? parseDateParam(endParam, "end", userTimezone)
      : defaultEnd;

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: "Format startDate atau endDate tidak valid." },
        { status: 400 }
      );
    }

    if (startDate > endDate) {
      return NextResponse.json(
        { error: "Tanggal mulai tidak boleh lebih besar dari tanggal akhir." },
        { status: 400 }
      );
    }

    const entityType = parseEntityType(searchParams.get("entityType"));

    const report = await getDetailedFinancialReport({
      userId: user.id,
      startDate,
      endDate,
      entityType,
      timezone: userTimezone,
    });

    return NextResponse.json({
      ...report,
      merchant: {
        businessName: dbUser?.businessName || null,
        ownerName: dbUser?.name || null,
        email: dbUser?.email || user.email || null,
        whatsappPhone: dbUser?.whatsappPhone || null,
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error generating financial report:", error);
    return NextResponse.json(
      { error: "Gagal memuat laporan keuangan." },
      { status: 500 }
    );
  }
}
