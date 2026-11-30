"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { StoreQrCode } from "@/components/wa-commerce/store-qr-code";
import {
  buildWhatsAppStoreLink,
  slugifyStoreName,
} from "@/lib/store-code";
import {
  ArrowLeft,
  BellRing,
  Building2,
  Clock,
  Loader2,
  Percent,
  Phone,
  QrCode,
  Save,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  DEFAULT_USER_TIMEZONE,
  INDONESIA_TIMEZONES,
  resolveUserTimezone,
} from "@/lib/timezone";

function previewNormalizedPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export default function EditBusinessPage() {
  const [bizLoading, setBizLoading] = useState(true);
  const [bizError, setBizError] = useState<string | null>(null);
  const [bizSaving, setBizSaving] = useState(false);

  const [businessName, setBusinessName] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [timezone, setTimezone] = useState<string>(DEFAULT_USER_TIMEZONE);
  const [savedStoreCode, setSavedStoreCode] = useState("");
  const [qrisMdrPercent, setQrisMdrPercent] = useState("0.7");
  const [ewalletMdrPercent, setEwalletMdrPercent] = useState("2");
  const [vaFlatFee, setVaFlatFee] = useState("4000");
  const [cogsThresholdPercent, setCogsThresholdPercent] = useState("5");
  const [weeklyReportEnabled, setWeeklyReportEnabled] = useState(true);
  const [isTableSystemActive, setIsTableSystemActive] = useState(false);

  useEffect(() => {
    const loadBusinessSettings = async () => {
      setBizLoading(true);
      setBizError(null);
      try {
        const res = await fetch("/api/settings");
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat pengaturan bisnis.");
        }

        setBusinessName(data.businessName || "");
        setWhatsappPhone(data.whatsappPhone || "");
        setTimezone(resolveUserTimezone(data.timezone));
        setSavedStoreCode(data.storeCode || "");
        setQrisMdrPercent(
          String(Number(((data.qrisMdrRate ?? 0.007) * 100).toFixed(4)))
        );
        setEwalletMdrPercent(
          String(Number(((data.ewalletMdrRate ?? 0.02) * 100).toFixed(4)))
        );
        setVaFlatFee(String(data.vaFlatFee ?? 4000));
        setCogsThresholdPercent(
          String(Number(((data.cogsAlertThreshold ?? 0.05) * 100).toFixed(2)))
        );
        setWeeklyReportEnabled(data.weeklyReportEnabled ?? true);
        setIsTableSystemActive(Boolean(data.isTableSystemActive));
      } catch (err) {
        setBizError(
          err instanceof Error
            ? err.message
            : "Gagal memuat pengaturan bisnis."
        );
      } finally {
        setBizLoading(false);
      }
    };

    loadBusinessSettings();
  }, []);

  const handleSaveBusinessSettings = async (e: React.FormEvent) => {
    e.preventDefault();

    const qrisNum = Number(qrisMdrPercent);
    const ewalletNum = Number(ewalletMdrPercent);
    const vaNum = Number(vaFlatFee);
    const cogsNum = Number(cogsThresholdPercent);

    if (!Number.isFinite(qrisNum) || qrisNum < 0 || qrisNum > 50) {
      toast.error("Tarif MDR QRIS harus antara 0% sampai 50%.");
      return;
    }
    if (!Number.isFinite(ewalletNum) || ewalletNum < 0 || ewalletNum > 50) {
      toast.error("Tarif MDR E-Wallet harus antara 0% sampai 50%.");
      return;
    }
    if (!Number.isFinite(vaNum) || vaNum < 0) {
      toast.error("Biaya flat Virtual Account harus angka >= 0.");
      return;
    }
    if (!Number.isFinite(cogsNum) || cogsNum < 0.1 || cogsNum > 100) {
      toast.error("Ambang alert kenaikan HPP harus antara 0.1% sampai 100%.");
      return;
    }

    setBizSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: businessName.trim(),
          whatsappPhone: whatsappPhone.trim(),
          timezone,
          qrisMdrRate: Number((qrisNum / 100).toFixed(6)),
          ewalletMdrRate: Number((ewalletNum / 100).toFixed(6)),
          vaFlatFee: Math.round(vaNum),
          cogsAlertThreshold: Number((cogsNum / 100).toFixed(6)),
          weeklyReportEnabled,
          isTableSystemActive,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Gagal menyimpan pengaturan bisnis.");
      }

      setBusinessName(payload.businessName || "");
      setWhatsappPhone(payload.whatsappPhone || "");
      setTimezone(resolveUserTimezone(payload.timezone));
      setSavedStoreCode(payload.storeCode || "");
      setQrisMdrPercent(
        String(Number(((payload.qrisMdrRate ?? 0.007) * 100).toFixed(4)))
      );
      setEwalletMdrPercent(
        String(Number(((payload.ewalletMdrRate ?? 0.02) * 100).toFixed(4)))
      );
      setVaFlatFee(String(payload.vaFlatFee ?? 4000));
      setCogsThresholdPercent(
        String(Number(((payload.cogsAlertThreshold ?? 0.05) * 100).toFixed(2)))
      );
      setWeeklyReportEnabled(Boolean(payload.weeklyReportEnabled));
      setIsTableSystemActive(Boolean(payload.isTableSystemActive));

      toast.success(
        "Pengaturan bisnis, MDR, dan Weekly Advisor berhasil disimpan."
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan pengaturan bisnis."
      );
    } finally {
      setBizSaving(false);
    }
  };

  const normalizedPhonePreview = previewNormalizedPhone(whatsappPhone);
  const draftBusinessSlug = slugifyStoreName(businessName.trim());
  const previewStoreCode =
    draftBusinessSlug.length >= 2 ? draftBusinessSlug : savedStoreCode;
  const previewStoreWaLink = previewStoreCode
    ? buildWhatsAppStoreLink(previewStoreCode)
    : "";

  return (
    <div className="flex flex-col">
      <div className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <div>
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="-ml-3 h-10 px-3 text-sm sm:text-base text-muted-foreground"
          >
            <Link href="/wa-commerce">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Kembali ke WA Commerce
            </Link>
          </Button>
        </div>

        {/* UMKM Business Profile, Auto QR Preview, MDR Rates, COGS Alert & Weekly WhatsApp Advisor */}
        <Card className="border-border/60 rounded-2xl shadow-xs">
          <CardHeader>
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 shrink-0">
                <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="min-w-0 space-y-1">
                <CardTitle className="text-lg sm:text-xl">
                  Profil Usaha, Tarif MDR &amp; Penasihat Mingguan
                </CardTitle>
                <CardDescription className="text-sm sm:text-base">
                  Atur identitas UMKM, nomor WhatsApp merchant, rekonsiliasi MDR
                  payment gateway, dan ambang peringatan kenaikan HPP.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {bizLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-11 w-full rounded-xl" />
                <Skeleton className="h-11 w-full rounded-xl" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Skeleton className="h-11 w-full rounded-xl" />
                  <Skeleton className="h-11 w-full rounded-xl" />
                  <Skeleton className="h-11 w-full rounded-xl" />
                </div>
              </div>
            ) : bizError ? (
              <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-base text-rose-700 dark:text-rose-400">
                {bizError}
              </div>
            ) : (
              <form
                onSubmit={handleSaveBusinessSettings}
                className="space-y-6"
              >
                {/* Business Identity */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <Label
                      htmlFor="business-name"
                      className="text-sm sm:text-base font-medium"
                    >
                      Nama Usaha / UMKM
                    </Label>
                    <Input
                      id="business-name"
                      type="text"
                      placeholder="Contoh: Kopi Nusantara"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="h-11 text-base px-3.5"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label
                      htmlFor="whatsapp-phone"
                      className="flex items-center gap-1.5 text-sm sm:text-base font-medium"
                    >
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      Nomor WhatsApp Bisnis
                    </Label>
                    <Input
                      id="whatsapp-phone"
                      type="tel"
                      placeholder="081234567890 atau 6281234567890"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      className="h-11 text-base px-3.5 tabular-nums"
                    />
                    <p className="text-sm text-muted-foreground">
                      {normalizedPhonePreview ? (
                        <>
                          Format tersimpan:{" "}
                          <span className="font-medium text-foreground tabular-nums">
                            {normalizedPhonePreview}
                          </span>
                        </>
                      ) : (
                        "Otomatis dinormalisasi ke format 628... untuk bot WA & laporan mingguan."
                      )}
                    </p>
                  </div>
                </div>

                {/* Business Timezone */}
                <div className="space-y-2.5">
                  <Label className="flex items-center gap-1.5 text-sm sm:text-base font-medium">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    Zona Waktu Usaha (Rekap Harian &amp; Struk WA)
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {INDONESIA_TIMEZONES.map((tzOption) => {
                      const isActive = timezone === tzOption.value;
                      return (
                        <button
                          key={tzOption.value}
                          type="button"
                          onClick={() => setTimezone(tzOption.value)}
                          className={cn(
                            "flex flex-col items-start gap-1 rounded-xl border-2 px-4 py-3 text-left transition-all duration-150 cursor-pointer",
                            isActive
                              ? "border-blue-600 bg-blue-600/5"
                              : "border-border/60 hover:border-border hover:bg-accent/50"
                          )}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span
                              className={cn(
                                "text-sm sm:text-base font-semibold",
                                isActive
                                  ? "text-blue-600 dark:text-blue-400"
                                  : "text-foreground"
                              )}
                            >
                              {tzOption.shortLabel} ({tzOption.offsetLabel})
                            </span>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {tzOption.regionHint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Auto-Generated Store QR Preview */}
                {previewStoreWaLink && (
                  <div className="pt-4 border-t border-border/60 space-y-3">
                    <div className="flex items-center gap-2">
                      <QrCode className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <h3 className="text-base sm:text-lg font-semibold">
                        Pratinjau QR Toko Otomatis
                      </h3>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-border/60 bg-muted/25 p-4">
                      <StoreQrCode
                        url={previewStoreWaLink}
                        storeCode={previewStoreCode}
                        businessName={businessName.trim() || undefined}
                        compact
                      />
                      <div className="space-y-1.5 min-w-0 text-center sm:text-left">
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                          <span className="text-base font-semibold text-foreground">
                            QR dibuat otomatis dari Link Toko Anda
                          </span>
                          <Badge
                            variant="outline"
                            className="font-mono text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                          >
                            TOKO {previewStoreCode}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Setiap toko mendapatkan kode QR berbeda secara
                          otomatis tanpa perlu mengunggah gambar manual.
                        </p>
                        <p className="text-xs font-mono text-foreground/80 break-all">
                          {previewStoreWaLink}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* MDR Configuration */}
                <div className="pt-4 border-t border-border/60 space-y-4">
                  <div className="flex items-center gap-2">
                    <Percent className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-base sm:text-lg font-semibold">
                      Konfigurasi Biaya MDR Payment Gateway
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <div className="space-y-2">
                      <Label
                        htmlFor="qris-mdr"
                        className="text-sm sm:text-base font-medium"
                      >
                        MDR QRIS (%)
                      </Label>
                      <Input
                        id="qris-mdr"
                        type="number"
                        step="0.01"
                        min="0"
                        max="50"
                        value={qrisMdrPercent}
                        onChange={(e) => setQrisMdrPercent(e.target.value)}
                        className="h-11 text-base px-3.5 tabular-nums"
                      />
                      <p className="text-sm text-muted-foreground">
                        Standar reguler: 0.7%
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="ewallet-mdr"
                        className="text-sm sm:text-base font-medium"
                      >
                        MDR E-Wallet (%)
                      </Label>
                      <Input
                        id="ewallet-mdr"
                        type="number"
                        step="0.01"
                        min="0"
                        max="50"
                        value={ewalletMdrPercent}
                        onChange={(e) => setEwalletMdrPercent(e.target.value)}
                        className="h-11 text-base px-3.5 tabular-nums"
                      />
                      <p className="text-sm text-muted-foreground">
                        GoPay / ShopeePay: 2%
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="va-flat-fee"
                        className="text-sm sm:text-base font-medium"
                      >
                        Biaya Flat VA (Rp)
                      </Label>
                      <Input
                        id="va-flat-fee"
                        type="number"
                        step="100"
                        min="0"
                        value={vaFlatFee}
                        onChange={(e) => setVaFlatFee(e.target.value)}
                        className="h-11 text-base px-3.5 tabular-nums"
                      />
                      <p className="text-sm text-muted-foreground">
                        Default Virtual Account: Rp 4.000
                      </p>
                    </div>
                  </div>
                </div>

                {/* COGS Alert Threshold & Weekly Advisor Toggle */}
                <div className="pt-4 border-t border-border/60 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
                    <div className="space-y-2">
                      <Label
                        htmlFor="cogs-threshold"
                        className="flex items-center gap-1.5 text-sm sm:text-base font-medium"
                      >
                        <BellRing className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        Ambang Peringatan Kenaikan HPP (%)
                      </Label>
                      <Input
                        id="cogs-threshold"
                        type="number"
                        step="0.5"
                        min="0.1"
                        max="100"
                        value={cogsThresholdPercent}
                        onChange={(e) =>
                          setCogsThresholdPercent(e.target.value)
                        }
                        className="h-11 text-base px-3.5 tabular-nums"
                      />
                      <p className="text-sm text-muted-foreground">
                        Peringatan muncul jika harga satuan bahan baku naik
                        minimal sebesar persentase ini.
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-muted/30 p-4">
                      <div className="space-y-1">
                        <Label
                          htmlFor="weekly-report-toggle"
                          className="text-base font-medium cursor-pointer"
                        >
                          Ringkasan Mingguan WhatsApp
                        </Label>
                        <p className="text-sm text-muted-foreground">
                          Kirim laporan laba bersih, tren mingguan, dan saran
                          margin ke WhatsApp secara berkala.
                        </p>
                      </div>
                      <Switch
                        id="weekly-report-toggle"
                        checked={weeklyReportEnabled}
                        onCheckedChange={setWeeklyReportEnabled}
                        aria-label="Aktifkan ringkasan mingguan WhatsApp"
                      />
                    </div>
                  </div>

                  {/* Table System (Sistem Meja) Toggle */}
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-muted/30 p-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <UtensilsCrossed className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <Label
                          htmlFor="table-system-toggle"
                          className="text-base font-medium cursor-pointer"
                        >
                          Sistem Meja (Table System)
                        </Label>
                        <Badge
                          variant="outline"
                          className={
                            isTableSystemActive
                              ? "text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                              : "text-xs font-medium bg-muted text-muted-foreground border-border"
                          }
                        >
                          {isTableSystemActive ? "ON" : "OFF"}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Jika aktif, bot WhatsApp meminta nomor meja pelanggan
                        sebelum memesan. Repeat order yang sudah lunas dalam 1
                        jam terakhir otomatis menggunakan nomor meja sebelumnya.
                      </p>
                    </div>
                    <Switch
                      id="table-system-toggle"
                      checked={isTableSystemActive}
                      onCheckedChange={setIsTableSystemActive}
                      aria-label="Aktifkan Sistem Meja"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    type="submit"
                    disabled={bizSaving}
                    className="h-11 px-6 gap-2 text-base bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {bizSaving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        <span>Simpan Pengaturan Bisnis</span>
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
