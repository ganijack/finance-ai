import type {
  MdrCalculationInput,
  MdrReconciliationResult,
} from "@/types/contracts";

export const DEFAULT_MDR_RATES = {
  qrisMdrRate: 0.007,
  ewalletMdrRate: 0.02,
  vaFlatFee: 4000,
} as const;

const EWALLET_TYPES = new Set([
  "gopay",
  "shopeepay",
  "dana",
  "ovo",
  "linkaja",
  "e_wallet",
]);

const VA_AND_FLAT_TYPES = new Set([
  "bank_transfer",
  "echannel",
  "permata",
  "bca_va",
  "bni_va",
  "bri_va",
  "cimb_va",
  "cstore",
]);

export function calculateMdrReconciliation(
  input: MdrCalculationInput
): MdrReconciliationResult {
  const grossAmount = Math.max(0, Math.round(Number(input.grossAmount) || 0));
  const paymentType = (input.paymentType || "qris").toLowerCase().trim();
  const qrisRate = input.rates?.qrisMdrRate ?? DEFAULT_MDR_RATES.qrisMdrRate;
  const ewalletRate =
    input.rates?.ewalletMdrRate ?? DEFAULT_MDR_RATES.ewalletMdrRate;
  const vaFlatFee = input.rates?.vaFlatFee ?? DEFAULT_MDR_RATES.vaFlatFee;

  let mdrFee = 0;
  let rateLabel = "";

  if (paymentType === "qris") {
    mdrFee = Math.round(grossAmount * qrisRate);
    rateLabel = `QRIS ${(qrisRate * 100).toFixed(1)}%`;
  } else if (EWALLET_TYPES.has(paymentType)) {
    mdrFee = Math.round(grossAmount * ewalletRate);
    rateLabel = `${paymentType.toUpperCase()} ${(ewalletRate * 100).toFixed(1)}%`;
  } else if (VA_AND_FLAT_TYPES.has(paymentType)) {
    mdrFee = Math.round(vaFlatFee);
    rateLabel = `VA Flat Rp${Math.round(vaFlatFee).toLocaleString("id-ID")}`;
  } else if (paymentType === "credit_card") {
    mdrFee = Math.round(grossAmount * 0.029) + 2000;
    rateLabel = "Credit Card 2.9% + Rp2.000";
  } else {
    mdrFee = Math.round(grossAmount * qrisRate);
    rateLabel = `${paymentType.toUpperCase()} ${(qrisRate * 100).toFixed(1)}%`;
  }

  mdrFee = Math.min(Math.max(0, mdrFee), grossAmount);
  const netBankPayout = Math.max(0, grossAmount - mdrFee);

  return {
    grossAmount,
    mdrFee,
    netBankPayout,
    paymentType,
    rateLabel,
  };
}

export function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}
