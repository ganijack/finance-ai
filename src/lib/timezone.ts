export interface IndonesiaTimezoneOption {
  value: "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura";
  shortLabel: "WIB" | "WITA" | "WIT";
  offsetLabel: "GMT+7" | "GMT+8" | "GMT+9";
  offsetIso: "+07:00" | "+08:00" | "+09:00";
  regionHint: string;
}

export const INDONESIA_TIMEZONES: readonly IndonesiaTimezoneOption[] = [
  {
    value: "Asia/Jakarta",
    shortLabel: "WIB",
    offsetLabel: "GMT+7",
    offsetIso: "+07:00",
    regionHint: "Sumatera, Jawa, Kalbar, Kalteng",
  },
  {
    value: "Asia/Makassar",
    shortLabel: "WITA",
    offsetLabel: "GMT+8",
    offsetIso: "+08:00",
    regionHint: "Bali, NTB, NTT, Sulawesi, Kalsel, Kaltim, Kaltara",
  },
  {
    value: "Asia/Jayapura",
    shortLabel: "WIT",
    offsetLabel: "GMT+9",
    offsetIso: "+09:00",
    regionHint: "Maluku, Papua",
  },
] as const;

export const DEFAULT_USER_TIMEZONE = "Asia/Jakarta";

export function isValidIanaTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a stored merchant timezone. Legacy rows created with Prisma's
 * default `"UTC"` fall back to WIB (`Asia/Jakarta`) for Indonesian UMKM.
 */
export function resolveUserTimezone(tz?: string | null): string {
  const cleaned = tz?.trim();
  if (!cleaned || cleaned.toUpperCase() === "UTC") {
    return DEFAULT_USER_TIMEZONE;
  }
  return isValidIanaTimezone(cleaned) ? cleaned : DEFAULT_USER_TIMEZONE;
}

export function getTimezoneShortLabel(tz?: string | null): string {
  const resolved = resolveUserTimezone(tz);
  const preset = INDONESIA_TIMEZONES.find((item) => item.value === resolved);
  if (preset) return preset.shortLabel;

  try {
    const parts = new Intl.DateTimeFormat("id-ID", {
      timeZone: resolved,
      timeZoneName: "short",
    }).formatToParts(new Date());
    return parts.find((p) => p.type === "timeZoneName")?.value || "WIB";
  } catch {
    return "WIB";
  }
}

export function getTimezoneOffsetIso(tz?: string | null): string {
  const resolved = resolveUserTimezone(tz);
  const preset = INDONESIA_TIMEZONES.find((item) => item.value === resolved);
  if (preset) return preset.offsetIso;

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: resolved,
      timeZoneName: "longOffset",
    }).formatToParts(new Date());
    const raw = parts.find((p) => p.type === "timeZoneName")?.value || "GMT+07:00";
    const match = /GMT([+-]\d{2}:\d{2})/.exec(raw);
    return match ? match[1] : "+07:00";
  } catch {
    return "+07:00";
  }
}

/**
 * Formats a Date into `YYYY-MM-DD` in the user's local timezone.
 */
export function toLocalDateKey(date: Date, tz?: string | null): string {
  const resolved = resolveUserTimezone(tz);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: resolved,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Parses a `YYYY-MM-DD` string into an inclusive start or end Date in the user's timezone.
 */
export function getLocalDayBoundary(
  dateKey: string,
  boundary: "start" | "end",
  tz?: string | null
): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;

  const offset = getTimezoneOffsetIso(tz);
  const timePart = boundary === "start" ? "00:00:00.000" : "23:59:59.999";
  const parsed = new Date(`${match[1]}-${match[2]}-${match[3]}T${timePart}${offset}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Midtrans webhook `settlement_time` / `transaction_time` is formatted as
 * `"YYYY-MM-DD HH:mm:ss"` in WIB (UTC+7) WITHOUT an explicit timezone offset.
 * Calling `new Date("2026-11-29 18:29:06")` on UTC servers (Vercel) shifts the
 * timestamp +7 hours into the future. This parser attaches `+07:00` whenever
 * no offset is present.
 */
export function parseMidtransTimestamp(raw?: string | null): Date {
  if (!raw || typeof raw !== "string") {
    return new Date();
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return new Date();
  }

  // Offset-less Midtrans datetime: "YYYY-MM-DD HH:mm:ss" or "YYYY-MM-DDTHH:mm:ss"
  const naiveMatch =
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/.exec(trimmed);
  if (naiveMatch) {
    const parsed = new Date(`${naiveMatch[1]}T${naiveMatch[2]}+07:00`);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}
