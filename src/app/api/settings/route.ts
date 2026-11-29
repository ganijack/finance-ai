import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { buildStoreCode, buildWhatsAppStoreLink } from "@/lib/store-code";

function normalizeWhatsappPhone(raw: unknown): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  if (raw === null || raw === undefined) {
    return { valid: true, value: null };
  }
  if (typeof raw !== "string") {
    return {
      valid: false,
      value: null,
      error: "Format nomor WhatsApp tidak valid.",
    };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }

  const digits = trimmed.replace(/\D/g, "");
  let normalized = digits;

  if (digits.startsWith("0")) {
    normalized = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    normalized = `62${digits}`;
  } else if (digits.startsWith("62")) {
    normalized = digits;
  }

  if (!/^628\d{7,13}$/.test(normalized)) {
    return {
      valid: false,
      value: null,
      error:
        "Format nomor WhatsApp harus nomor Indonesia valid (contoh: 6281234567890 atau 081234567890).",
    };
  }

  return { valid: true, value: normalized };
}

function parseFiniteNumber(
  value: unknown,
  min: number,
  max: number
): number | null {
  if (value === undefined || value === null || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

// GET /api/settings
export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [existingSettings, dbUser] = await Promise.all([
      prisma.userSettings.findUnique({
        where: { userId: user.id },
      }),
      prisma.user.findUnique({
        where: { id: user.id },
        select: {
          id: true,
          name: true,
          username: true,
          businessName: true,
          whatsappPhone: true,
        },
      }),
    ]);

    let settings = existingSettings;

    // Create default settings if not found
    if (!settings) {
      settings = await prisma.userSettings.create({
        data: {
          userId: user.id,
          currency: "IDR",
          theme: "system",
        },
      });
    }

    const storeCode = buildStoreCode({
      id: dbUser?.id ?? user.id,
      username: dbUser?.username,
      businessName: dbUser?.businessName,
      name: dbUser?.name,
    });
    const storeWaLink = buildWhatsAppStoreLink(storeCode);

    return NextResponse.json({
      ...settings,
      businessName: dbUser?.businessName ?? "",
      whatsappPhone: dbUser?.whatsappPhone ?? "",
      storeCode,
      storeWaLink,
    });
  } catch (error) {
    console.error("Error fetching settings:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// PUT /api/settings
export async function PUT(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const {
      currency,
      theme,
      language,
      timezone,
      businessName,
      whatsappPhone,
      qrisMdrRate,
      ewalletMdrRate,
      vaFlatFee,
      cogsAlertThreshold,
      weeklyReportEnabled,
    } = body;

    const settingsUpdate: Prisma.UserSettingsUpdateInput = {};

    if (typeof currency === "string" && currency.trim()) {
      settingsUpdate.currency = currency.trim();
    }
    if (typeof theme === "string" && theme.trim()) {
      settingsUpdate.theme = theme.trim();
    }
    if (typeof language === "string" && language.trim()) {
      settingsUpdate.language = language.trim();
    }
    if (typeof timezone === "string" && timezone.trim()) {
      settingsUpdate.timezone = timezone.trim();
    }

    if (qrisMdrRate !== undefined) {
      const parsed = parseFiniteNumber(qrisMdrRate, 0, 0.5);
      if (parsed === null) {
        return NextResponse.json(
          { error: "Tarif MDR QRIS harus antara 0% hingga 50%." },
          { status: 400 }
        );
      }
      settingsUpdate.qrisMdrRate = parsed;
    }

    if (ewalletMdrRate !== undefined) {
      const parsed = parseFiniteNumber(ewalletMdrRate, 0, 0.5);
      if (parsed === null) {
        return NextResponse.json(
          { error: "Tarif MDR E-Wallet harus antara 0% hingga 50%." },
          { status: 400 }
        );
      }
      settingsUpdate.ewalletMdrRate = parsed;
    }

    if (vaFlatFee !== undefined) {
      const parsed = parseFiniteNumber(vaFlatFee, 0, 1000000);
      if (parsed === null) {
        return NextResponse.json(
          { error: "Biaya flat Virtual Account harus berupa angka >= 0." },
          { status: 400 }
        );
      }
      settingsUpdate.vaFlatFee = parsed;
    }

    if (cogsAlertThreshold !== undefined) {
      const parsed = parseFiniteNumber(cogsAlertThreshold, 0.001, 1);
      if (parsed === null) {
        return NextResponse.json(
          { error: "Ambang alert kenaikan COGS harus antara 0.1% hingga 100%." },
          { status: 400 }
        );
      }
      settingsUpdate.cogsAlertThreshold = parsed;
    }

    if (typeof weeklyReportEnabled === "boolean") {
      settingsUpdate.weeklyReportEnabled = weeklyReportEnabled;
    }

    const userUpdate: Prisma.UserUpdateInput = {};
    let shouldUpdateUser = false;

    if (businessName !== undefined) {
      if (businessName !== null && typeof businessName !== "string") {
        return NextResponse.json(
          { error: "Nama usaha harus berupa teks." },
          { status: 400 }
        );
      }
      const cleaned = typeof businessName === "string" ? businessName.trim() : "";
      userUpdate.businessName = cleaned || null;
      shouldUpdateUser = true;
    }

    if (whatsappPhone !== undefined) {
      const phoneCheck = normalizeWhatsappPhone(whatsappPhone);
      if (!phoneCheck.valid) {
        return NextResponse.json(
          { error: phoneCheck.error },
          { status: 400 }
        );
      }
      userUpdate.whatsappPhone = phoneCheck.value;
      shouldUpdateUser = true;
    }

    if (shouldUpdateUser) {
      await prisma.user.upsert({
        where: { id: user.id },
        update: userUpdate,
        create: {
          id: user.id,
          email: user.email || "",
          businessName:
            typeof userUpdate.businessName === "string"
              ? userUpdate.businessName
              : null,
          whatsappPhone:
            typeof userUpdate.whatsappPhone === "string"
              ? userUpdate.whatsappPhone
              : null,
        },
      });
    }

    const settings = await prisma.userSettings.upsert({
      where: { userId: user.id },
      update: settingsUpdate,
      create: {
        userId: user.id,
        currency: typeof currency === "string" && currency ? currency : "IDR",
        theme: typeof theme === "string" && theme ? theme : "system",
        qrisMdrRate:
          typeof settingsUpdate.qrisMdrRate === "number"
            ? settingsUpdate.qrisMdrRate
            : 0.007,
        ewalletMdrRate:
          typeof settingsUpdate.ewalletMdrRate === "number"
            ? settingsUpdate.ewalletMdrRate
            : 0.02,
        vaFlatFee:
          typeof settingsUpdate.vaFlatFee === "number"
            ? settingsUpdate.vaFlatFee
            : 4000,
        cogsAlertThreshold:
          typeof settingsUpdate.cogsAlertThreshold === "number"
            ? settingsUpdate.cogsAlertThreshold
            : 0.05,
        weeklyReportEnabled:
          typeof settingsUpdate.weeklyReportEnabled === "boolean"
            ? settingsUpdate.weeklyReportEnabled
            : true,
      },
    });

    const updatedUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        businessName: true,
        whatsappPhone: true,
      },
    });

    return NextResponse.json({
      ...settings,
      businessName: updatedUser?.businessName ?? "",
      whatsappPhone: updatedUser?.whatsappPhone ?? "",
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Nomor WhatsApp ini sudah terdaftar pada akun lain." },
        { status: 409 }
      );
    }

    console.error("Error updating settings:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
