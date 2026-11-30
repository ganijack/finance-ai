import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { buildStoreCode, buildWhatsAppStoreLink } from "@/lib/store-code";
import {
  DEFAULT_USER_TIMEZONE,
  isValidIanaTimezone,
  resolveUserTimezone,
} from "@/lib/timezone";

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
          avatarUrl: true,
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
          timezone: DEFAULT_USER_TIMEZONE,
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
      timezone: resolveUserTimezone(settings.timezone),
      fullName: dbUser?.name ?? "",
      username: dbUser?.username ?? "",
      avatarUrl: dbUser?.avatarUrl ?? "",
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
      fullName,
      username,
      businessName,
      whatsappPhone,
      qrisMdrRate,
      ewalletMdrRate,
      vaFlatFee,
      cogsAlertThreshold,
      weeklyReportEnabled,
      isTableSystemActive,
      is_table_system_active,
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
      const cleanedTz = timezone.trim();
      if (!isValidIanaTimezone(cleanedTz)) {
        return NextResponse.json(
          { error: "Zona waktu tidak valid." },
          { status: 400 }
        );
      }
      settingsUpdate.timezone = cleanedTz;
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

    const rawTableSystem =
      typeof isTableSystemActive === "boolean"
        ? isTableSystemActive
        : typeof is_table_system_active === "boolean"
        ? is_table_system_active
        : undefined;

    if (typeof rawTableSystem === "boolean") {
      settingsUpdate.isTableSystemActive = rawTableSystem;
    }

    const userUpdate: Prisma.UserUpdateInput = {};
    let shouldUpdateUser = false;

    if (fullName !== undefined) {
      if (fullName !== null && typeof fullName !== "string") {
        return NextResponse.json(
          { error: "Nama lengkap harus berupa teks." },
          { status: 400 }
        );
      }
      const cleaned = typeof fullName === "string" ? fullName.trim() : "";
      userUpdate.name = cleaned || null;
      shouldUpdateUser = true;
    }

    if (username !== undefined) {
      if (username !== null && typeof username !== "string") {
        return NextResponse.json(
          { error: "Username harus berupa teks." },
          { status: 400 }
        );
      }
      const cleaned =
        typeof username === "string" ? username.trim().replace(/^@+/, "") : "";
      if (cleaned && !/^[a-zA-Z0-9._]{3,30}$/.test(cleaned)) {
        return NextResponse.json(
          {
            error:
              "Username harus 3-30 karakter (huruf, angka, titik, atau underscore).",
          },
          { status: 400 }
        );
      }
      userUpdate.username = cleaned || null;
      shouldUpdateUser = true;
    }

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
          name:
            typeof userUpdate.name === "string" ? userUpdate.name : null,
          username:
            typeof userUpdate.username === "string"
              ? userUpdate.username
              : null,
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
        timezone:
          typeof settingsUpdate.timezone === "string"
            ? settingsUpdate.timezone
            : DEFAULT_USER_TIMEZONE,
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
        isTableSystemActive:
          typeof settingsUpdate.isTableSystemActive === "boolean"
            ? settingsUpdate.isTableSystemActive
            : false,
      },
    });

    const updatedUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        username: true,
        avatarUrl: true,
        businessName: true,
        whatsappPhone: true,
      },
    });

    const storeCode = buildStoreCode({
      id: updatedUser?.id ?? user.id,
      username: updatedUser?.username,
      businessName: updatedUser?.businessName,
      name: updatedUser?.name,
    });
    const storeWaLink = buildWhatsAppStoreLink(storeCode);

    return NextResponse.json({
      ...settings,
      timezone: resolveUserTimezone(settings.timezone),
      fullName: updatedUser?.name ?? "",
      username: updatedUser?.username ?? "",
      avatarUrl: updatedUser?.avatarUrl ?? "",
      businessName: updatedUser?.businessName ?? "",
      whatsappPhone: updatedUser?.whatsappPhone ?? "",
      storeCode,
      storeWaLink,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(",")
        : String(error.meta?.target ?? "");
      if (target.includes("username")) {
        return NextResponse.json(
          { error: "Username ini sudah digunakan oleh akun lain." },
          { status: 409 }
        );
      }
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
