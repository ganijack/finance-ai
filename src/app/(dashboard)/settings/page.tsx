"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUser } from "@/hooks/use-user";
import { useCurrency } from "@/components/providers/currency-provider";
import { useLanguage } from "@/components/providers/language-provider";
import Link from "next/link";
import {
  User,
  AtSign,
  Calendar,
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
import {
  DEFAULT_USER_TIMEZONE,
  INDONESIA_TIMEZONES,
  resolveUserTimezone,
} from "@/lib/timezone";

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

  const [dbFullName, setDbFullName] = useState("");
  const [dbUsername, setDbUsername] = useState("");
  const [dbAvatarUrl, setDbAvatarUrl] = useState("");
  const [timezone, setTimezone] = useState<string>(DEFAULT_USER_TIMEZONE);
  const [savingTimezone, setSavingTimezone] = useState(false);

  useEffect(() => {
    const loadProfileFallback = async () => {
      try {
        const res = await fetch("/api/settings");
        if (!res.ok) return;
        const data = await res.json();
        setDbFullName(data.fullName || "");
        setDbUsername(data.username || "");
        setDbAvatarUrl(data.avatarUrl || "");
        if (data.timezone) {
          setTimezone(resolveUserTimezone(data.timezone));
        }
      } catch {
        // Fallback silently to Supabase user_metadata
      }
    };

    loadProfileFallback();
  }, []);

  const handleTimezoneSelect = async (nextTimezone: string) => {
    if (nextTimezone === timezone || savingTimezone) return;
    const prevTimezone = timezone;
    setTimezone(nextTimezone);
    setSavingTimezone(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timezone: nextTimezone }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Gagal menyimpan zona waktu.");
      }
      const option = INDONESIA_TIMEZONES.find((item) => item.value === nextTimezone);
      toast.success(
        option
          ? `Zona waktu diubah ke ${option.shortLabel} (${option.offsetLabel}).`
          : `Zona waktu diubah ke ${nextTimezone}.`
      );
    } catch (error) {
      setTimezone(prevTimezone);
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan zona waktu."
      );
    } finally {
      setSavingTimezone(false);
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
      className="flex items-center gap-3 w-full px-3 py-2.5 text-left text-base rounded-lg hover:bg-accent/50 transition-colors"
    >
      <span className="text-xl">{c.flag}</span>
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{c.code}</p>
        <p className="text-sm text-muted-foreground truncate">{c.name}</p>
      </div>
      {currency === c.code && (
        <Check className="h-4 w-4 text-primary shrink-0" />
      )}
    </button>
  );

  const pendingCurrencyInfo = pendingCurrency
    ? getCurrencyByCode(pendingCurrency)
    : null;

  const fullName =
    (typeof user?.user_metadata?.full_name === "string" &&
      user.user_metadata.full_name.trim()) ||
    dbFullName ||
    "";
  const rawUsername =
    (typeof user?.user_metadata?.username === "string" &&
      user.user_metadata.username.trim()) ||
    dbUsername ||
    "";
  const formattedUsername = rawUsername
    ? `@${rawUsername.replace(/^@/, "")}`
    : "";
  const avatarUrl =
    (typeof user?.user_metadata?.avatar_url === "string" &&
      user.user_metadata.avatar_url.trim()) ||
    dbAvatarUrl ||
    "";
  const joinedLabel = user?.created_at
    ? new Date(user.created_at).toLocaleDateString(
        language === "id" ? "id-ID" : "en-US",
        {
          month: "long",
          year: "numeric",
        }
      )
    : "-";
  const avatarInitial = (fullName || user?.email || "?")[0];

  return (
    <div className="flex flex-col">
      <div className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Profile */}
        <Card className="border-border/60 rounded-2xl shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 shrink-0">
                <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <CardTitle className="text-lg sm:text-xl">
                {t("settings.profile")}
              </CardTitle>
            </div>
            <Button
              variant="outline"
              size="sm"
              asChild
              className="h-10 px-4 text-sm sm:text-base"
            >
              <Link href="/settings/profile">{t("settings.editProfile")}</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-5">
            {loading ? (
              <div className="flex items-center gap-2.5">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-base text-muted-foreground">
                  {t("common.loading")}
                </span>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white text-xl font-semibold uppercase overflow-hidden">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt={fullName || user?.email || "Profile avatar"}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      avatarInitial
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg sm:text-xl font-semibold truncate">
                      {fullName || user?.email || t("settings.notSet")}
                    </p>
                    <p className="text-sm sm:text-base text-muted-foreground truncate">
                      {formattedUsername || user?.email || "-"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-border/60">
                  <div className="rounded-xl border border-border/60 bg-muted/25 p-3.5 min-w-0">
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <User className="h-4 w-4 shrink-0" />
                      <span>{t("settings.fullName")}</span>
                    </div>
                    <p
                      className={cn(
                        "mt-1 text-base font-medium truncate",
                        !fullName && "text-muted-foreground italic font-normal"
                      )}
                    >
                      {fullName || t("settings.notSet")}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/60 bg-muted/25 p-3.5 min-w-0">
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <AtSign className="h-4 w-4 shrink-0" />
                      <span>{t("settings.username")}</span>
                    </div>
                    <p
                      className={cn(
                        "mt-1 text-base font-medium truncate",
                        !formattedUsername &&
                          "text-muted-foreground italic font-normal"
                      )}
                    >
                      {formattedUsername || t("settings.notSet")}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/60 bg-muted/25 p-3.5 min-w-0">
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Mail className="h-4 w-4 shrink-0" />
                      <span>{t("settings.email")}</span>
                    </div>
                    <p className="mt-1 text-base font-medium truncate">
                      {user?.email || "-"}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/60 bg-muted/25 p-3.5 min-w-0">
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Calendar className="h-4 w-4 shrink-0" />
                      <span>{t("settings.joined")}</span>
                    </div>
                    <p className="mt-1 text-base font-medium truncate">
                      {joinedLabel}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Currency & Language */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Currency */}
          <Card className="border-border/60 rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 shrink-0">
                <DollarSign className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <CardTitle className="text-lg sm:text-xl">
                {t("settings.currency")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Popover open={currencyOpen} onOpenChange={setCurrencyOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start font-normal h-11 text-base"
                  >
                    <span className="text-xl mr-2">{currencyInfo.flag}</span>
                    <span className="font-medium">{currencyInfo.code}</span>
                    <span className="text-muted-foreground ml-2 truncate">
                      ({currencyInfo.symbol})
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-[min(340px,calc(100vw-2rem))] p-0"
                  align="start"
                >
                  <div className="p-3 border-b border-border/40">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search currency..."
                        value={currencySearch}
                        onChange={(e) => setCurrencySearch(e.target.value)}
                        className="pl-9 h-10 text-base"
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
                        <p className="text-center text-base text-muted-foreground py-4">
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
            <CardHeader className="flex flex-row items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 shrink-0">
                <Globe className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <CardTitle className="text-lg sm:text-xl">
                {t("settings.language")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-medium truncate">
                    {language === "id" ? "Bahasa Indonesia" : "English (US)"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("settings.language.desc")}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant={language === "en" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setLanguage("en")}
                    className="h-10 px-4 text-sm font-medium"
                  >
                    EN
                  </Button>
                  <Button
                    variant={language === "id" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setLanguage("id")}
                    className="h-10 px-4 text-sm font-medium"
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
            <CardHeader className="flex flex-row items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 shrink-0">
                <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              </div>
              <CardTitle className="text-lg sm:text-xl">
                {t("settings.timezone")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                {INDONESIA_TIMEZONES.map((tzOption) => {
                  const isActive = timezone === tzOption.value;
                  return (
                    <button
                      key={tzOption.value}
                      type="button"
                      disabled={savingTimezone}
                      onClick={() => handleTimezoneSelect(tzOption.value)}
                      className={cn(
                        "flex flex-col items-center gap-0.5 rounded-xl border-2 p-3 transition-all duration-150 cursor-pointer active:scale-[0.97] disabled:opacity-60",
                        isActive
                          ? "border-amber-600 bg-amber-500/10"
                          : "border-border/60 hover:border-border hover:bg-accent/50"
                      )}
                    >
                      <span
                        className={cn(
                          "text-sm font-semibold",
                          isActive
                            ? "text-amber-700 dark:text-amber-400"
                            : "text-foreground"
                        )}
                      >
                        {tzOption.shortLabel}
                      </span>
                      <span
                        className={cn(
                          "text-xs tabular-nums",
                          isActive
                            ? "text-amber-700/80 dark:text-amber-400/80"
                            : "text-muted-foreground"
                        )}
                      >
                        {tzOption.offsetLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {INDONESIA_TIMEZONES.find((item) => item.value === timezone)
                  ?.regionHint || timezone}
              </p>
            </CardContent>
          </Card>

          {/* Theme */}
          <Card className="border-border/60 rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 shrink-0">
                <Palette className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <CardTitle className="text-lg sm:text-xl">
                {t("settings.appearance")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-2.5">
                {themes.map((themeItem) => {
                  const Icon = themeItem.icon;
                  const isActive = theme === themeItem.value;
                  return (
                    <button
                      key={themeItem.value}
                      type="button"
                      onClick={() => setTheme(themeItem.value)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border-2 p-3 transition-all duration-150 cursor-pointer active:scale-[0.97]",
                        isActive
                          ? "border-blue-600 bg-blue-600/5"
                          : "border-border/60 hover:border-border hover:bg-accent/50"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-5 w-5",
                          isActive
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-muted-foreground"
                        )}
                      />
                      <span
                        className={cn(
                          "text-sm font-medium",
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
                <p className="text-base font-semibold">Sign out</p>
                <p className="text-sm text-muted-foreground">
                  Sign out of your account on this device
                </p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                onClick={signOut}
                className="gap-2 h-10 px-4 text-sm sm:text-base shrink-0"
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
                  Perhatian: Semua transaksi akan dikonversi. Nilai asli tetap
                  disimpan sebagai cadangan.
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
