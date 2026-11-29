"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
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
import { useUser } from "@/hooks/use-user";
import { useCurrency } from "@/components/providers/currency-provider";
import { useLanguage } from "@/components/providers/language-provider";
import Link from "next/link";
import {
  User,
  Palette,
  DollarSign,
  LogOut,
  Moon,
  Sun,
  Monitor,
  Mail,
  Loader2,
  Globe,
  Clock,
  Search,
  Check,
  AlertTriangle,
  ArrowRight,
  Building2,
  Phone,
  Percent,
  BellRing,
  Save,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  getPopularCurrencies,
  getOtherCurrencies,
  getCurrencyByCode,
  type CurrencyInfo,
} from "@/lib/currencies";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

function previewNormalizedPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export default function SettingsPage() {
  const { user, loading, signOut } = useUser();
  const { theme, setTheme } = useTheme();
  const { currency, currencyInfo, changeCurrency } = useCurrency();
  const { language, setLanguage, t } = useLanguage();
  const router = useRouter();

  const [currencySearch, setCurrencySearch] = useState("");
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingCurrency, setPendingCurrency] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);

  // Business, MDR, COGS Alert & Weekly Advisor settings
  const [bizLoading, setBizLoading] = useState(true);
  const [bizError, setBizError] = useState<string | null>(null);
  const [bizSaving, setBizSaving] = useState(false);

  const [businessName, setBusinessName] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [qrisMdrPercent, setQrisMdrPercent] = useState("0.7");
  const [ewalletMdrPercent, setEwalletMdrPercent] = useState("2");
  const [vaFlatFee, setVaFlatFee] = useState("4000");
  const [cogsThresholdPercent, setCogsThresholdPercent] = useState("5");
  const [weeklyReportEnabled, setWeeklyReportEnabled] = useState(true);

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
          qrisMdrRate: Number((qrisNum / 100).toFixed(6)),
          ewalletMdrRate: Number((ewalletNum / 100).toFixed(6)),
          vaFlatFee: Math.round(vaNum),
          cogsAlertThreshold: Number((cogsNum / 100).toFixed(6)),
          weeklyReportEnabled,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Gagal menyimpan pengaturan bisnis.");
      }

      setBusinessName(payload.businessName || "");
      setWhatsappPhone(payload.whatsappPhone || "");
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

      toast.success("Pengaturan bisnis, MDR, dan Weekly Advisor berhasil disimpan.");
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

  const themes = [
    { value: "light", labelKey: "settings.light" as const, icon: Sun },
    { value: "dark", labelKey: "settings.dark" as const, icon: Moon },
    { value: "system", labelKey: "settings.system" as const, icon: Monitor },
  ];

  const filteredPopular = getPopularCurrencies().filter(
    (c) =>
      currencySearch === "" ||
      c.name.toLowerCase().includes(currencySearch.toLowerCase()) ||
      c.code.toLowerCase().includes(currencySearch.toLowerCase())
  );

  const filteredOther = getOtherCurrencies().filter(
    (c) =>
      currencySearch === "" ||
      c.name.toLowerCase().includes(currencySearch.toLowerCase()) ||
      c.code.toLowerCase().includes(currencySearch.toLowerCase())
  );

  const handleCurrencySelect = async (code: string) => {
    setCurrencyOpen(false);
    setCurrencySearch("");
    if (code === currency) return;

    setPendingCurrency(code);

    // Fetch exchange rate for confirmation dialog
    try {
      const res = await fetch(
        `/api/currency/convert?from=${currency}&to=${code}`
      );
      if (res.ok) {
        const data = await res.json();
        setExchangeRate(data.rate);
      }
    } catch {
      setExchangeRate(null);
    }

    setConfirmOpen(true);
  };

  const handleConfirmConvert = async () => {
    if (!pendingCurrency) return;

    setConverting(true);
    try {
      await changeCurrency(pendingCurrency);
      toast.success(
        `Currency changed to ${pendingCurrency}! All data has been converted.`
      );
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to convert currency"
      );
    } finally {
      setConverting(false);
      setConfirmOpen(false);
      setPendingCurrency(null);
      setExchangeRate(null);
    }
  };

  const renderCurrencyItem = (c: CurrencyInfo) => (
    <button
      key={c.code}
      type="button"
      onClick={() => handleCurrencySelect(c.code)}
      className="flex items-center gap-3 w-full px-3 py-2 text-left text-sm rounded-lg hover:bg-accent/50 transition-colors"
    >
      <span className="text-lg">{c.flag}</span>
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{c.code}</p>
        <p className="text-xs text-muted-foreground truncate">{c.name}</p>
      </div>
      {currency === c.code && (
        <Check className="h-4 w-4 text-primary shrink-0" />
      )}
    </button>
  );

  const pendingCurrencyInfo = pendingCurrency
    ? getCurrencyByCode(pendingCurrency)
    : null;
  const normalizedPhonePreview = previewNormalizedPhone(whatsappPhone);

  return (
    <div className="flex flex-col">
      <div className="flex-1 p-4 sm:p-6 space-y-6 max-w-3xl w-full">
        {/* Profile */}
        <Card className="border-border/60 rounded-2xl shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10">
                <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <CardTitle className="text-base">{t("settings.profile")}</CardTitle>
            </div>
            <Button variant="outline" size="sm" asChild className="h-9">
              <Link href="/settings/profile">{t("settings.editProfile")}</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading...</span>
              </div>
            ) : (
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white text-lg font-semibold uppercase">
                  {user?.email?.[0] || "?"}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <p className="text-sm font-medium truncate">{user?.email}</p>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("settings.joined")}{" "}
                    {user?.created_at
                      ? new Date(user.created_at).toLocaleDateString(
                          language === "id" ? "id-ID" : "en-US",
                          {
                            month: "long",
                            year: "numeric",
                          }
                        )
                      : "-"}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* UMKM Business Profile, MDR Rates, COGS Alert & Weekly WhatsApp Advisor */}
        <Card className="border-border/60 rounded-2xl shadow-xs">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10 shrink-0">
                <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-base">
                  Profil Usaha, Tarif MDR &amp; Penasihat Mingguan
                </CardTitle>
                <CardDescription>
                  Atur identitas UMKM, nomor WhatsApp merchant, rekonsiliasi MDR payment gateway, dan ambang peringatan kenaikan HPP.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {bizLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-10 w-full rounded-xl" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                </div>
              </div>
            ) : bizError ? (
              <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm text-rose-700 dark:text-rose-400">
                {bizError}
              </div>
            ) : (
              <form onSubmit={handleSaveBusinessSettings} className="space-y-5">
                {/* Business Identity */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="business-name">Nama Usaha / UMKM</Label>
                    <Input
                      id="business-name"
                      type="text"
                      placeholder="Contoh: Kopi Nusantara"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="text-base md:text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label
                      htmlFor="whatsapp-phone"
                      className="flex items-center gap-1.5"
                    >
                      <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                      Nomor WhatsApp Bisnis
                    </Label>
                    <Input
                      id="whatsapp-phone"
                      type="tel"
                      placeholder="081234567890 atau 6281234567890"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      className="text-base md:text-sm tabular-nums"
                    />
                    <p className="text-xs text-muted-foreground">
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

                {/* MDR Configuration */}
                <div className="pt-3 border-t border-border/60 space-y-3">
                  <div className="flex items-center gap-2">
                    <Percent className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-sm font-semibold">
                      Konfigurasi Biaya MDR Payment Gateway
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="qris-mdr">MDR QRIS (%)</Label>
                      <Input
                        id="qris-mdr"
                        type="number"
                        step="0.01"
                        min="0"
                        max="50"
                        value={qrisMdrPercent}
                        onChange={(e) => setQrisMdrPercent(e.target.value)}
                        className="text-base md:text-sm tabular-nums"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Standar reguler: 0.7%
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="ewallet-mdr">MDR E-Wallet (%)</Label>
                      <Input
                        id="ewallet-mdr"
                        type="number"
                        step="0.01"
                        min="0"
                        max="50"
                        value={ewalletMdrPercent}
                        onChange={(e) => setEwalletMdrPercent(e.target.value)}
                        className="text-base md:text-sm tabular-nums"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        GoPay / ShopeePay: 2%
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="va-flat-fee">
                        Biaya Flat VA (Rp)
                      </Label>
                      <Input
                        id="va-flat-fee"
                        type="number"
                        step="100"
                        min="0"
                        value={vaFlatFee}
                        onChange={(e) => setVaFlatFee(e.target.value)}
                        className="text-base md:text-sm tabular-nums"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Default Virtual Account: Rp 4.000
                      </p>
                    </div>
                  </div>
                </div>

                {/* COGS Alert Threshold & Weekly Advisor Toggle */}
                <div className="pt-3 border-t border-border/60 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="cogs-threshold"
                        className="flex items-center gap-1.5"
                      >
                        <BellRing className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        Ambang Peringatan Kenaikan HPP (%)
                      </Label>
                      <Input
                        id="cogs-threshold"
                        type="number"
                        step="0.5"
                        min="0.1"
                        max="100"
                        value={cogsThresholdPercent}
                        onChange={(e) => setCogsThresholdPercent(e.target.value)}
                        className="text-base md:text-sm tabular-nums"
                      />
                      <p className="text-xs text-muted-foreground">
                        Peringatan muncul jika harga satuan bahan baku naik minimal sebesar persentase ini.
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-muted/30 p-3.5">
                      <div className="space-y-0.5">
                        <Label
                          htmlFor="weekly-report-toggle"
                          className="text-sm font-medium cursor-pointer"
                        >
                          Ringkasan Mingguan WhatsApp
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Kirim laporan laba bersih, tren mingguan, dan saran margin ke WhatsApp secara berkala.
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
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    type="submit"
                    disabled={bizSaving}
                    className="h-10 px-5 gap-2 bg-blue-600 hover:bg-blue-700 text-white"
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

        {/* Currency & Language */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Currency */}
          <Card className="border-border/60 rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10">
                <DollarSign className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <CardTitle className="text-base">{t("settings.currency")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Popover open={currencyOpen} onOpenChange={setCurrencyOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start font-normal h-10"
                  >
                    <span className="text-lg mr-2">{currencyInfo.flag}</span>
                    <span className="font-medium">{currencyInfo.code}</span>
                    <span className="text-muted-foreground ml-2 truncate">
                      ({currencyInfo.symbol})
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-[min(320px,calc(100vw-2rem))] p-0"
                  align="start"
                >
                  <div className="p-3 border-b border-border/40">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search currency..."
                        value={currencySearch}
                        onChange={(e) => setCurrencySearch(e.target.value)}
                        className="pl-9 h-9 text-base md:text-sm"
                      />
                    </div>
                  </div>
                  <div className="max-h-[280px] overflow-y-auto p-2">
                    {filteredPopular.length > 0 && (
                      <>
                        <p className="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Popular
                        </p>
                        {filteredPopular.map(renderCurrencyItem)}
                      </>
                    )}
                    {filteredOther.length > 0 && (
                      <>
                        <div className="my-2 border-t border-border/40" />
                        <p className="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          All Currencies
                        </p>
                        {filteredOther.map(renderCurrencyItem)}
                      </>
                    )}
                    {filteredPopular.length === 0 &&
                      filteredOther.length === 0 && (
                        <p className="text-center text-sm text-muted-foreground py-4">
                          No currency found
                        </p>
                      )}
                  </div>
                </PopoverContent>
              </Popover>
            </CardContent>
          </Card>

          {/* Language */}
          <Card className="border-border/60 rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10">
                <Globe className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <CardTitle className="text-base">{t("settings.language")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">
                    {language === "id" ? "Bahasa Indonesia" : "English (US)"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.language.desc")}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant={language === "en" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setLanguage("en")}
                    className="h-9 px-3.5 text-xs"
                  >
                    EN
                  </Button>
                  <Button
                    variant={language === "id" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setLanguage("id")}
                    className="h-9 px-3.5 text-xs"
                  >
                    ID
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Theme & Timezone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Timezone */}
          <Card className="border-border/60 rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10">
                <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              </div>
              <CardTitle className="text-base">{t("settings.timezone")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Asia/Jakarta</p>
                  <p className="text-xs text-muted-foreground">GMT+7</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Theme */}
          <Card className="border-border/60 rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10">
                <Palette className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <CardTitle className="text-base">
                {t("settings.appearance")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-2">
                {themes.map((themeItem) => {
                  const Icon = themeItem.icon;
                  const isActive = theme === themeItem.value;
                  return (
                    <button
                      key={themeItem.value}
                      type="button"
                      onClick={() => setTheme(themeItem.value)}
                      className={cn(
                        "flex flex-col items-center gap-1 rounded-xl border-2 p-2.5 transition-all duration-150 cursor-pointer active:scale-[0.97]",
                        isActive
                          ? "border-blue-600 bg-blue-600/5"
                          : "border-border/60 hover:border-border hover:bg-accent/50"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4",
                          isActive
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-muted-foreground"
                        )}
                      />
                      <span
                        className={cn(
                          "text-[11px] font-medium",
                          isActive
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-muted-foreground"
                        )}
                      >
                        {t(themeItem.labelKey)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Logout */}
        <Card className="border-border/60 rounded-2xl shadow-xs">
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Sign out</p>
                <p className="text-xs text-muted-foreground">
                  Sign out of your account on this device
                </p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                onClick={signOut}
                className="gap-2 h-9 shrink-0"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Currency Conversion Confirmation Dialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Change Currency
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  Are you sure you want to change your currency? All your
                  financial data will be converted.
                </p>
                <div className="flex items-center justify-center gap-3 py-3 px-4 rounded-lg bg-muted/50">
                  <div className="text-center">
                    <p className="text-lg">{currencyInfo.flag}</p>
                    <p className="text-sm font-bold">{currencyInfo.code}</p>
                  </div>
                  <ArrowRight className="h-5 w-5 text-muted-foreground" />
                  <div className="text-center">
                    <p className="text-lg">{pendingCurrencyInfo?.flag}</p>
                    <p className="text-sm font-bold">
                      {pendingCurrencyInfo?.code}
                    </p>
                  </div>
                </div>
                {exchangeRate && (
                  <p className="text-sm text-center text-muted-foreground tabular-nums">
                    Exchange rate: 1 {currencyInfo.code} ={" "}
                    {exchangeRate.toFixed(6)} {pendingCurrency}
                  </p>
                )}
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Perhatian: Semua transaksi akan dikonversi. Nilai asli tetap disimpan sebagai cadangan.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={converting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmConvert}
              disabled={converting}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {converting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Converting...
                </>
              ) : (
                "Convert & Change"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
