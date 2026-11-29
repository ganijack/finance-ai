"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandLogo } from "@/components/shared/brand-logo";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";
import { Loader2, Search, Check, Eye, EyeOff } from "lucide-react";
import { CURRENCIES, getPopularCurrencies, getOtherCurrencies, type CurrencyInfo } from "@/lib/currencies";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [currency, setCurrency] = useState("IDR");
  const [currencySearch, setCurrencySearch] = useState("");
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  const selectedCurrency = CURRENCIES.find(c => c.code === currency) || CURRENCIES[0];

  const filteredPopular = getPopularCurrencies().filter(c =>
    currencySearch === "" ||
    c.name.toLowerCase().includes(currencySearch.toLowerCase()) ||
    c.code.toLowerCase().includes(currencySearch.toLowerCase())
  );

  const filteredOther = getOtherCurrencies().filter(c =>
    currencySearch === "" ||
    c.name.toLowerCase().includes(currencySearch.toLowerCase()) ||
    c.code.toLowerCase().includes(currencySearch.toLowerCase())
  );

  const cleanedUsernamePreview = username.trim().replace(/^@+/, "");
  const isUsernameInvalid =
    cleanedUsernamePreview.length > 0 &&
    !/^[a-zA-Z0-9._]{3,30}$/.test(cleanedUsernamePreview);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanedFullName = fullName.trim();
    const cleanedUsername = username.trim().replace(/^@+/, "");

    if (!cleanedFullName) {
      toast.error("Full name is required.");
      return;
    }

    if (!/^[a-zA-Z0-9._]{3,30}$/.test(cleanedUsername)) {
      toast.error(
        "Username must be 3-30 characters and only contain letters, numbers, dots, or underscores."
      );
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    if (!acceptedTerms) {
      setTermsError(true);
      toast.error("Please agree to the Terms of Service to create an account.");
      return;
    }

    setTermsError(false);
    setLoading(true);

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: cleanedFullName,
            username: cleanedUsername,
          },
        },
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      // Save currency preference and sync profile identity to database
      try {
        await fetch("/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currency,
            fullName: cleanedFullName,
            username: cleanedUsername,
          }),
        });
      } catch {
        // Non-critical, settings will default to IDR
      }

      toast.success("Account created! Redirecting...");
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const renderCurrencyItem = (c: CurrencyInfo) => (
    <button
      key={c.code}
      type="button"
      onClick={() => {
        setCurrency(c.code);
        setCurrencyOpen(false);
        setCurrencySearch("");
      }}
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

  return (
    <Card className="border-border/40 shadow-xl">
      <CardHeader className="space-y-3 text-center">
        <div className="flex justify-center mb-8">
          <BrandLogo />
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight">
          Create an account
        </CardTitle>
        <CardDescription>
          Get started with FinanceAI for free
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleRegister}>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fullName">Full Name</Label>
            <Input
              id="fullName"
              type="text"
              placeholder="John Doe"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              autoComplete="name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              type="text"
              placeholder="johndoe"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              maxLength={30}
              autoComplete="username"
            />
            {isUsernameInvalid && (
              <p className="text-xs text-destructive">
                Use 3-30 characters: letters, numbers, dots, or underscores.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
                minLength={6}
                className="pr-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 h-9 w-9 text-muted-foreground hover:text-foreground"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            {password.length > 0 && password.length < 6 && (
              <p className="text-xs text-destructive">
                Password must be at least 6 characters.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm Password</Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
                minLength={6}
                className="pr-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 h-9 w-9 text-muted-foreground hover:text-foreground"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            {confirmPassword.length > 0 && password !== confirmPassword && (
              <p className="text-xs text-destructive">
                Passwords do not match.
              </p>
            )}
          </div>

          {/* Currency Selector */}
          <div className="space-y-2">
            <Label>Currency</Label>
            <Popover open={currencyOpen} onOpenChange={setCurrencyOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start font-normal"
                >
                  <span className="text-lg mr-2">{selectedCurrency.flag}</span>
                  <span className="font-medium">{selectedCurrency.code}</span>
                  <span className="text-muted-foreground ml-2 truncate">
                    ({selectedCurrency.name})
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[min(320px,calc(100vw-2rem))] p-0" align="start">
                <div className="p-3 border-b border-border/40">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search currency..."
                      value={currencySearch}
                      onChange={(e) => setCurrencySearch(e.target.value)}
                      className="pl-9 h-9"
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
                  {filteredPopular.length === 0 && filteredOther.length === 0 && (
                    <p className="text-center text-sm text-muted-foreground py-4">
                      No currency found
                    </p>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Terms of Service agreement */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-start gap-2.5">
              <Checkbox
                id="terms"
                checked={acceptedTerms}
                onCheckedChange={(checked) => {
                  const isChecked = checked === true;
                  setAcceptedTerms(isChecked);
                  if (isChecked) setTermsError(false);
                }}
                aria-invalid={termsError}
                className="mt-0.5"
              />
              <Label
                htmlFor="terms"
                className="text-sm font-normal leading-snug text-muted-foreground cursor-pointer"
              >
                I agree to the{" "}
                <a
                  href="/terms-of-service"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  Terms of Service
                </a>{" "}
                and{" "}
                <a
                  href="/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  Privacy Policy
                </a>
                .
              </Label>
            </div>
            {termsError && (
              <p className="text-xs text-destructive pl-6">
                You must accept the Terms of Service to continue.
              </p>
            )}
          </div>
        </CardContent>
        <CardFooter className="flex flex-col gap-4">
          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create Account
          </Button>
          <p className="text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
