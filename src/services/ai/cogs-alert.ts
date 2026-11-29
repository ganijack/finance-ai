import { prisma } from "@/lib/prisma";
import {
  normalizeMaterialName,
  normalizeNumber,
  normalizeUnit,
  roundMoney,
} from "./normalizer";
import type {
  CogsPriceHikeAlert,
  ExtractedTransactionItem,
} from "@/types/contracts";

const DEFAULT_COGS_ALERT_THRESHOLD = 0.05;

interface UnitConversionGroup {
  baseUnit: string;
  factorsToBase: Record<string, number>;
}

const CONVERTIBLE_UNIT_GROUPS: readonly UnitConversionGroup[] = [
  {
    baseUnit: "gram",
    factorsToBase: {
      gram: 1,
      kg: 1000,
    },
  },
  {
    baseUnit: "ml",
    factorsToBase: {
      ml: 1,
      liter: 1000,
    },
  },
  {
    baseUnit: "pcs",
    factorsToBase: {
      pcs: 1,
      lusin: 12,
    },
  },
];

function getCompatibleUnits(unit: string): string[] {
  for (const group of CONVERTIBLE_UNIT_GROUPS) {
    if (unit in group.factorsToBase) {
      return Object.keys(group.factorsToBase);
    }
  }
  return [unit];
}

/**
 * Converts a unit price from `fromUnit` into the equivalent price per `toUnit`.
 * Example: Rp 20/gram -> Rp 20,000/kg. Returns null if units are incompatible.
 */
function convertUnitPrice(
  pricePerFromUnit: number,
  fromUnit: string,
  toUnit: string
): number | null {
  if (fromUnit === toUnit) {
    return pricePerFromUnit;
  }

  for (const group of CONVERTIBLE_UNIT_GROUPS) {
    const fromFactor = group.factorsToBase[fromUnit];
    const toFactor = group.factorsToBase[toUnit];
    if (fromFactor !== undefined && toFactor !== undefined) {
      return roundMoney((pricePerFromUnit / fromFactor) * toFactor);
    }
  }

  return null;
}

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

function buildIndonesianAlertMessage(params: {
  materialName: string;
  unit: string;
  previousUnitPrice: number;
  currentUnitPrice: number;
  percentageIncrease: number;
  supplierName?: string;
}): string {
  const {
    materialName,
    unit,
    previousUnitPrice,
    currentUnitPrice,
    percentageIncrease,
    supplierName,
  } = params;

  const formattedPct = percentageIncrease.toLocaleString("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
  const priceDiff = currentUnitPrice - previousUnitPrice;
  const supplierClause = supplierName ? ` di ${supplierName}` : "";

  return [
    `⚠️ *Peringatan Kenaikan Harga Bahan Baku (HPP)*`,
    `Harga *${materialName}* naik *+${formattedPct}%* (+${formatRupiah(priceDiff)}/${unit})${supplierClause}.`,
    `Sebelumnya: ${formatRupiah(previousUnitPrice)}/${unit} -> Sekarang: ${formatRupiah(currentUnitPrice)}/${unit}.`,
    `Saran: bandingkan harga pemasok alternatif atau evaluasi ulang harga jual menu agar margin usaha tetap terjaga.`,
  ].join("\n");
}

export async function checkAndRecordCogsHikes(
  userId: string,
  items: ExtractedTransactionItem[],
  supplierName?: string,
  receiptId?: string
): Promise<CogsPriceHikeAlert[]> {
  if (!userId || !Array.isArray(items) || items.length === 0) {
    return [];
  }

  const cogsItems = items.filter((item) => {
    const unitPrice = normalizeNumber(item.unitPrice, 0);
    return (
      item.accountingGroup === "COGS" &&
      item.type !== "INCOME" &&
      unitPrice > 0
    );
  });

  if (cogsItems.length === 0) {
    return [];
  }

  const userSettings = await prisma.userSettings.findUnique({
    where: { userId },
    select: { cogsAlertThreshold: true },
  });

  const rawThreshold = userSettings?.cogsAlertThreshold;
  const threshold =
    typeof rawThreshold === "number" &&
    Number.isFinite(rawThreshold) &&
    rawThreshold > 0
      ? rawThreshold > 1
        ? rawThreshold / 100
        : rawThreshold
      : DEFAULT_COGS_ALERT_THRESHOLD;

  const cleanSupplierName = supplierName?.trim() || undefined;
  const alerts: CogsPriceHikeAlert[] = [];

  for (const item of cogsItems) {
    const currentUnitPrice = roundMoney(normalizeNumber(item.unitPrice, 0));
    if (currentUnitPrice <= 0) {
      continue;
    }

    const materialName = item.title?.trim() || item.normalizedMaterialName?.trim() || "";
    const normalizedName = normalizeMaterialName(
      item.normalizedMaterialName,
      materialName
    );
    if (!normalizedName) {
      continue;
    }

    const normalizedUnit = normalizeUnit(item.unit);
    const compatibleUnits = getCompatibleUnits(normalizedUnit);

    // 1. Find the latest recorded price for this user, material, and equivalent unit
    const previousRecord = await prisma.rawMaterialPrice.findFirst({
      where: {
        userId,
        normalizedName,
        unit: { in: compatibleUnits },
      },
      orderBy: { recordedAt: "desc" },
    });

    // 2. Persist the newly observed raw material unit price
    await prisma.rawMaterialPrice.create({
      data: {
        userId,
        normalizedName,
        displayName: materialName || normalizedName,
        unit: normalizedUnit,
        unitPrice: currentUnitPrice,
        supplierName: cleanSupplierName ?? null,
        receiptId: receiptId ?? null,
      },
    });

    // 3. Compare with previous equivalent unit price and emit alert if >= threshold
    if (!previousRecord || previousRecord.unitPrice <= 0) {
      continue;
    }

    const normalizedPrevUnit = normalizeUnit(previousRecord.unit);
    const comparablePreviousPrice = convertUnitPrice(
      previousRecord.unitPrice,
      normalizedPrevUnit,
      normalizedUnit
    );

    if (comparablePreviousPrice === null || comparablePreviousPrice <= 0) {
      continue;
    }

    const ratioIncrease =
      (currentUnitPrice - comparablePreviousPrice) / comparablePreviousPrice;

    if (ratioIncrease >= threshold) {
      const percentageIncrease = Math.round(ratioIncrease * 10000) / 100;
      const displayMaterial = materialName || normalizedName;
      const alertMessage = buildIndonesianAlertMessage({
        materialName: displayMaterial,
        unit: normalizedUnit,
        previousUnitPrice: comparablePreviousPrice,
        currentUnitPrice,
        percentageIncrease,
        supplierName: cleanSupplierName,
      });

      const alert: CogsPriceHikeAlert = {
        materialName: displayMaterial,
        normalizedName,
        unit: normalizedUnit,
        previousUnitPrice: comparablePreviousPrice,
        currentUnitPrice,
        percentageIncrease,
        ...(cleanSupplierName ? { supplierName: cleanSupplierName } : {}),
        alertMessage,
      };

      alerts.push(alert);

      await prisma.notification.create({
        data: {
          userId,
          title: `Kenaikan Harga Bahan Baku: ${displayMaterial}`,
          message: alertMessage,
          type: "WARNING",
        },
      });
    }
  }

  return alerts;
}
