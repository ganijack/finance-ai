import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { getDetailedFinancialReport } from "@/services/ledger";
import type { EntityType } from "@/types/contracts";

function parseDateParam(
  raw: string | null,
  boundary: "start" | "end"
): Date | null {
  if (!raw) return null;

  // Date-only format YYYY-MM-DD: normalize to full inclusive day boundary
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    if (boundary === "start") {
      return new Date(year, month, day, 0, 0, 0, 0);
    }
    return new Date(year, month, day, 23, 59, 59, 999);
  }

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

    const { searchParams } = new URL(request.url);
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const defaultEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999
    );

    const startParam = searchParams.get("startDate");
    const endParam = searchParams.get("endDate");
    const startDate = startParam
      ? parseDateParam(startParam, "start")
      : defaultStart;
    const endDate = endParam ? parseDateParam(endParam, "end") : defaultEnd;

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

    const [report, dbUser] = await Promise.all([
      getDetailedFinancialReport({
        userId: user.id,
        startDate,
        endDate,
        entityType,
      }),
      prisma.user.findUnique({
        where: { id: user.id },
        select: {
          businessName: true,
          name: true,
          email: true,
          whatsappPhone: true,
        },
      }),
    ]);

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
