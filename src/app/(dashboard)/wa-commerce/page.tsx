"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { StoreQrCode } from "@/components/wa-commerce/store-qr-code";
import { toast } from "sonner";
import {
  Package,
  ShoppingCart,
  TrendingUp,
  Plus,
  Pencil,
  Trash2,
  ToggleLeft,
  ToggleRight,
  ChevronLeft,
  ChevronRight,
  Phone,
  ExternalLink,
  MessageSquare,
  Percent,
  Wallet,
  FileSpreadsheet,
  Building2,
  Copy,
  Check,
  Store,
  QrCode,
  UtensilsCrossed,
  User as UserIcon,
} from "lucide-react";

type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  active: boolean;
  createdAt: string;
  _count: { orderItems: number };
};

type OrderItem = {
  id: string;
  quantity: number;
  price: number;
  product: { name: string };
};

type Order = {
  id: string;
  customerPhone: string;
  customerName: string | null;
  tableNumber: string | null;
  totalAmount: number;
  status: string;
  paymentLink: string | null;
  paymentType: string | null;
  mdrFee: number;
  netAmount: number | null;
  paidAt: string | null;
  createdAt: string;
  items: OrderItem[];
};

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatPaymentType(paymentType: string | null | undefined): string {
  if (!paymentType) return "Transfer / Online";
  const key = paymentType.toLowerCase();
  const labels: Record<string, string> = {
    qris: "QRIS",
    gopay: "GoPay",
    shopeepay: "ShopeePay",
    dana: "DANA",
    ovo: "OVO",
    bank_transfer: "Virtual Account",
    echannel: "Mandiri VA",
    permata: "Permata VA",
    cstore: "Gerai Retail",
    credit_card: "Kartu Kredit",
  };
  return labels[key] || paymentType.replace(/_/g, " ").toUpperCase();
}

function getOrderNetAmount(order: Order): number {
  if (typeof order.netAmount === "number" && Number.isFinite(order.netAmount)) {
    return order.netAmount;
  }
  return Math.max(0, order.totalAmount - (order.mdrFee || 0));
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, { badge: string; dot: string; label: string }> = {
    PAID: {
      badge:
        "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
      dot: "bg-emerald-500",
      label: "Lunas",
    },
    PENDING: {
      badge:
        "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/25",
      dot: "bg-amber-500",
      label: "Menunggu",
    },
    CANCELED: {
      badge:
        "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/25",
      dot: "bg-rose-500",
      label: "Batal",
    },
  };
  const current = styles[status] || {
    badge: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground",
    label: status,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${current.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${current.dot}`} />
      {current.label}
    </span>
  );
}

// ========== STAT CARD ==========
function StatCard({
  icon: Icon,
  label,
  value,
  subtitle,
  color,
  valueClassName,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  subtitle?: string;
  color: string;
  valueClassName?: string;
}) {
  return (
    <Card className="shadow-xs border-border/60 rounded-2xl">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start gap-3.5">
          <div className={`p-2.5 rounded-xl shrink-0 ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs sm:text-sm text-muted-foreground font-medium truncate">
              {label}
            </p>
            <p
              className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums mt-0.5 truncate ${
                valueClassName || "text-foreground"
              }`}
            >
              {value}
            </p>
            {subtitle && (
              <p className="text-xs text-muted-foreground mt-0.5 truncate tabular-nums">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ========== PRODUCT DIALOG ==========
function ProductDialog({
  open,
  onOpenChange,
  product,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  product: Product | null;
  onSubmit: (data: {
    name: string;
    description: string;
    price: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (product) {
      setName(product.name);
      setDescription(product.description || "");
      setPrice(product.price.toString());
    } else {
      setName("");
      setDescription("");
      setPrice("");
    }
  }, [product, open]);

  const handleSubmit = async () => {
    if (!name || !price) {
      toast.error("Nama dan harga wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ name, description, price });
      onOpenChange(false);
    } catch {
      // handled in parent
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {product ? "Edit Produk" : "Tambah Produk Baru"}
          </DialogTitle>
          <DialogDescription>
            {product
              ? "Ubah detail produk yang akan ditampilkan di WhatsApp."
              : "Produk ini akan muncul di menu WhatsApp bot."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              Nama Produk
            </label>
            <Input
              placeholder="Kopi Susu Gula Aren"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="text-base md:text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              Deskripsi (opsional)
            </label>
            <Input
              placeholder="Kopi susu dengan gula aren asli"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="text-base md:text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              Harga (Rp)
            </label>
            <Input
              type="number"
              placeholder="25000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="text-base md:text-sm tabular-nums"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {submitting ? "Menyimpan..." : product ? "Simpan" : "Tambah"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ========== MAIN PAGE ==========
export default function WACommercePage() {
  // Products
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Orders (paginated)
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [orderStatus, setOrderStatus] = useState("all");
  const [orderPage, setOrderPage] = useState(1);
  const [orderTotalPages, setOrderTotalPages] = useState(1);
  const [orderTotal, setOrderTotal] = useState(0);

  // Full PAID orders summary for accurate Gross vs MDR vs Net Payout cards
  const [paidSummary, setPaidSummary] = useState({
    grossSales: 0,
    totalMdr: 0,
    netPayout: 0,
    paidCount: 0,
  });

  // Business Profile summary (loaded from /api/settings)
  const [businessProfile, setBusinessProfile] = useState({
    businessName: "",
    whatsappPhone: "",
    isTableSystemActive: false,
  });
  const [tableSystemSaving, setTableSystemSaving] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Tab
  const [activeTab, setActiveTab] = useState<"orders" | "products">("orders");

  // Multi-merchant store deep link info
  const [storeInfo, setStoreInfo] = useState<{
    businessName: string;
    storeCode: string;
    storeWaLink: string;
    whatsappPhone: string;
  } | null>(null);
  const [copiedStoreLink, setCopiedStoreLink] = useState(false);

  // ===== FETCH BUSINESS PROFILE & STORE DEEP LINK =====
  const fetchBusinessProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat profil usaha.");
      }
      setBusinessProfile({
        businessName: data.businessName || "",
        whatsappPhone: data.whatsappPhone || "",
        isTableSystemActive: Boolean(data.isTableSystemActive),
      });
      setStoreInfo({
        businessName: data.businessName || "",
        storeCode: data.storeCode || "",
        storeWaLink: data.storeWaLink || "",
        whatsappPhone: data.whatsappPhone || "",
      });
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Gagal memuat profil usaha."
      );
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const handleToggleTableSystem = async (nextValue: boolean) => {
    const prevValue = businessProfile.isTableSystemActive;
    setBusinessProfile((prev) => ({
      ...prev,
      isTableSystemActive: nextValue,
    }));
    setTableSystemSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isTableSystemActive: nextValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengubah status Sistem Meja.");
      }
      setBusinessProfile((prev) => ({
        ...prev,
        isTableSystemActive: Boolean(data.isTableSystemActive),
      }));
      toast.success(
        nextValue
          ? "Sistem Meja diaktifkan (ON). Bot WA akan meminta nomor meja pelanggan."
          : "Sistem Meja dinonaktifkan (OFF). Pelanggan langsung masuk ke menu."
      );
    } catch (err) {
      setBusinessProfile((prev) => ({
        ...prev,
        isTableSystemActive: prevValue,
      }));
      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal mengubah status Sistem Meja."
      );
    } finally {
      setTableSystemSaving(false);
    }
  };

  const handleCopyStoreLink = async () => {
    if (!storeInfo?.storeWaLink) return;
    try {
      await navigator.clipboard.writeText(storeInfo.storeWaLink);
      setCopiedStoreLink(true);
      toast.success("Link toko WhatsApp disalin!");
      setTimeout(() => setCopiedStoreLink(false), 2000);
    } catch {
      toast.error("Gagal menyalin link");
    }
  };
  // ===== FETCH PRODUCTS =====
  const fetchProducts = useCallback(async () => {
    setProductsLoading(true);
    try {
      const res = await fetch("/api/products");
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products);
      }
    } catch {
      toast.error("Gagal memuat produk");
    } finally {
      setProductsLoading(false);
    }
  }, []);

  // ===== FETCH PAID RECONCILIATION SUMMARY =====
  const fetchPaidSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/orders?status=PAID&page=1&limit=1000");
      if (res.ok) {
        const data = await res.json();
        const paidOrdersList: Order[] = data.orders || [];
        let grossSales = 0;
        let totalMdr = 0;
        let netPayout = 0;

        for (const order of paidOrdersList) {
          const gross = Number.isFinite(order.totalAmount)
            ? order.totalAmount
            : 0;
          const mdr = Number.isFinite(order.mdrFee) ? order.mdrFee : 0;
          const net = getOrderNetAmount(order);
          grossSales += gross;
          totalMdr += mdr;
          netPayout += net;
        }

        setPaidSummary({
          grossSales,
          totalMdr,
          netPayout,
          paidCount: data.total ?? paidOrdersList.length,
        });
      }
    } catch {
      // keep existing summary on network error
    }
  }, []);

  // ===== FETCH ORDERS =====
  const fetchOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("status", orderStatus);
      params.set("page", orderPage.toString());
      params.set("limit", "10");
      const res = await fetch(`/api/orders?${params}`);
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders);
        setOrderTotal(data.total);
        setOrderTotalPages(data.totalPages);
      }
    } catch {
      toast.error("Gagal memuat pesanan");
    } finally {
      setOrdersLoading(false);
    }
  }, [orderStatus, orderPage]);

  useEffect(() => {
    fetchBusinessProfile();
    fetchProducts();
    fetchPaidSummary();
  }, [fetchBusinessProfile, fetchProducts, fetchPaidSummary]);
  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);
  useEffect(() => {
    setOrderPage(1);
  }, [orderStatus]);

  // ===== PRODUCT ACTIONS =====
  const handleCreateProduct = async (data: {
    name: string;
    description: string;
    price: string;
  }) => {
    const res = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Failed");
    toast.success("Produk berhasil ditambahkan!");
    fetchProducts();
  };

  const handleUpdateProduct = async (data: {
    name: string;
    description: string;
    price: string;
  }) => {
    if (!editingProduct) return;
    const res = await fetch(`/api/products/${editingProduct.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Failed");
    toast.success("Produk berhasil diperbarui!");
    setEditingProduct(null);
    fetchProducts();
  };

  const handleToggleProduct = async (product: Product) => {
    const res = await fetch(`/api/products/${product.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !product.active }),
    });
    if (res.ok) {
      toast.success(
        product.active ? "Produk dinonaktifkan" : "Produk diaktifkan"
      );
      fetchProducts();
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!confirm("Yakin ingin menghapus produk ini?")) return;
    const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Produk dihapus");
      fetchProducts();
    }
  };

  // ===== STATS =====
  const activeProducts = products.filter((p) => p.active).length;
  const effectiveMdrRate =
    paidSummary.grossSales > 0
      ? ((paidSummary.totalMdr / paidSummary.grossSales) * 100).toFixed(2)
      : "0.00";

  return (
    <div className="flex flex-col">
      <div className="flex-1 p-4 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <MessageSquare className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              WA Commerce &amp; Rekonsiliasi MDR
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Kelola katalog WhatsApp, pantau pesanan, dan cocokkan Gross Sales terhadap potongan MDR serta Net Bank Payout.
            </p>
          </div>
          <Button variant="outline" size="sm" asChild className="h-9 gap-2 shrink-0">
            <Link href="/reports">
              <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Buka Laporan Laba Rugi</span>
            </Link>
          </Button>
        </div>

        {/* Profil Usaha Summary Card */}
        <Card className="border-border/60 rounded-2xl shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 shrink-0">
                <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <CardTitle className="text-lg sm:text-xl truncate">
                Profil Usaha
              </CardTitle>
            </div>
            <Button
              variant="outline"
              size="sm"
              asChild
              className="h-10 px-4 text-sm sm:text-base shrink-0"
            >
              <Link href="/wa-commerce/edit">Edit Usaha</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {profileLoading ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 space-y-4">
                  <Skeleton className="h-24 w-full rounded-xl" />
                  <Skeleton className="h-24 w-full rounded-xl" />
                </div>
                <div className="lg:col-span-5">
                  <Skeleton className="h-52 w-full rounded-xl" />
                </div>
              </div>
            ) : profileError ? (
              <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-sm sm:text-base text-rose-700 dark:text-rose-400">
                {profileError}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Left column: Top Nama Usaha, Bottom Nomor WABA */}
                <div className="lg:col-span-7 flex flex-col gap-4">
                  <div className="flex-1 rounded-xl border border-border/60 bg-muted/25 p-4 sm:p-5 flex flex-col justify-center min-w-0">
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Building2 className="h-4 w-4 shrink-0" />
                      <span>Nama Usaha / UMKM</span>
                    </div>
                    <p
                      className={`mt-1.5 text-base sm:text-lg font-semibold truncate ${
                        !businessProfile.businessName
                          ? "text-muted-foreground italic font-normal"
                          : "text-foreground"
                      }`}
                    >
                      {businessProfile.businessName || "Belum diatur"}
                    </p>
                  </div>

                  <div className="flex-1 rounded-xl border border-border/60 bg-muted/25 p-4 sm:p-5 flex flex-col justify-center min-w-0">
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Phone className="h-4 w-4 shrink-0" />
                      <span>Nomor WhatsApp Bisnis</span>
                    </div>
                    <p
                      className={`mt-1.5 text-base sm:text-lg font-semibold tabular-nums truncate ${
                        !businessProfile.whatsappPhone
                          ? "text-muted-foreground italic font-normal"
                          : "text-foreground"
                      }`}
                    >
                      {businessProfile.whatsappPhone || "Belum diatur"}
                    </p>
                  </div>

                  {/* Quick Toggle: Sistem Meja (Table System) */}
                  <div className="rounded-xl border border-border/60 bg-muted/25 p-4 sm:p-5 flex items-center justify-between gap-4 min-w-0">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <UtensilsCrossed className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="text-sm sm:text-base font-semibold text-foreground">
                          Sistem Meja
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            businessProfile.isTableSystemActive
                              ? "text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                              : "text-xs font-medium bg-muted text-muted-foreground border-border"
                          }
                        >
                          {businessProfile.isTableSystemActive ? "ON" : "OFF"}
                        </Badge>
                      </div>
                      <p className="text-xs sm:text-sm text-muted-foreground">
                        {businessProfile.isTableSystemActive
                          ? "Bot WA meminta nomor meja sebelum memesan (auto-isi untuk repeat order lunas < 1 jam)."
                          : "Bot WA melewati pertanyaan nomor meja dan langsung menampilkan menu."}
                      </p>
                    </div>
                    <Switch
                      checked={businessProfile.isTableSystemActive}
                      disabled={tableSystemSaving}
                      onCheckedChange={handleToggleTableSystem}
                      aria-label="Toggle Sistem Meja"
                    />
                  </div>
                </div>

                {/* Right column: Auto-generated Store QR Code from Link Toko */}
                <div className="lg:col-span-5 rounded-xl border border-border/60 bg-muted/25 p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-3 min-h-[230px]">
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <QrCode className="h-4 w-4 shrink-0" />
                    <span>QR Toko WhatsApp (Otomatis)</span>
                  </div>

                  {businessProfile.businessName && storeInfo?.storeWaLink ? (
                    <StoreQrCode
                      url={storeInfo.storeWaLink}
                      storeCode={storeInfo.storeCode}
                      businessName={businessProfile.businessName}
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-3 py-2">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-border bg-background/60 text-muted-foreground">
                        <QrCode className="h-8 w-8 opacity-50" />
                      </div>
                      <p className="text-sm text-muted-foreground max-w-[220px]">
                        Atur Nama Usaha terlebih dahulu agar QR unik toko Anda
                        otomatis dibuat.
                      </p>
                      <Button
                        size="sm"
                        asChild
                        className="h-10 px-4 gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <Link href="/wa-commerce/edit">
                          <Plus className="h-4 w-4" />
                          <span>Atur Nama Usaha</span>
                        </Link>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stat Cards: Gross Sales vs Total Potongan MDR vs Net Bank Payout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            icon={TrendingUp}
            label="Gross Sales (Lunas)"
            value={formatCurrency(paidSummary.grossSales)}
            subtitle={`${paidSummary.paidCount} pesanan lunas`}
            color="bg-blue-600/10 text-blue-600 dark:text-blue-400"
          />
          <StatCard
            icon={Percent}
            label="Total Potongan MDR"
            value={formatCurrency(paidSummary.totalMdr)}
            subtitle={`Rata-rata ${effectiveMdrRate}% dari gross`}
            color="bg-rose-500/15 text-rose-600 dark:text-rose-400"
            valueClassName="text-rose-600 dark:text-rose-400"
          />
          <StatCard
            icon={Wallet}
            label="Net Bank Payout"
            value={formatCurrency(paidSummary.netPayout)}
            subtitle="Dana bersih masuk rekening"
            color="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
            valueClassName="text-emerald-600 dark:text-emerald-400"
          />
          <StatCard
            icon={Package}
            label="Katalog & Pesanan"
            value={`${activeProducts} Produk`}
            subtitle={`${orderTotal} total pesanan tercatat`}
            color="bg-amber-500/15 text-amber-600 dark:text-amber-400"
          />
        </div>

        {/* Multi-Merchant Store Deep Link Card */}
        {storeInfo?.storeWaLink && (
          <Card className="shadow-xs border-border/60 rounded-2xl">
            <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                  <Store className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-foreground">
                      Link Toko WhatsApp {storeInfo.businessName ? `(${storeInfo.businessName})` : ""}
                    </h2>
                    <Badge
                      variant="outline"
                      className="font-mono text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                    >
                      TOKO {storeInfo.storeCode}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Bagikan link ini di bio Instagram atau QR meja agar pelanggan langsung masuk ke katalog toko Anda saat chat bot WhatsApp.
                  </p>
                  <p className="text-xs font-mono text-foreground/80 truncate">
                    {storeInfo.storeWaLink}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyStoreLink}
                  className="h-9 gap-2"
                >
                  {copiedStoreLink ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-500" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Salin Link</span>
                    </>
                  )}
                </Button>
                <Button
                  asChild
                  size="sm"
                  className="h-9 gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <a
                    href={storeInfo.storeWaLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Tes di WA</span>
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Tab Switcher */}
        <div className="flex gap-1 p-1 bg-muted/60 rounded-xl w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setActiveTab("orders")}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-all active:scale-[0.97] min-h-9 ${
              activeTab === "orders"
                ? "bg-background shadow-xs text-foreground border border-border/60"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShoppingCart className="h-4 w-4 inline mr-2" />
            Pesanan ({orderTotal})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("products")}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-all active:scale-[0.97] min-h-9 ${
              activeTab === "products"
                ? "bg-background shadow-xs text-foreground border border-border/60"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Package className="h-4 w-4 inline mr-2" />
            Produk ({products.length})
          </button>
        </div>

        {/* =================== ORDERS TAB =================== */}
        {activeTab === "orders" && (
          <Card className="shadow-xs border-border/60 rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg">Daftar Pesanan</CardTitle>
                  <CardDescription>
                    Pesanan WhatsApp lengkap dengan rincian metode bayar, potongan MDR, dan Net Bank Payout untuk transaksi lunas
                  </CardDescription>
                </div>
                <Select value={orderStatus} onValueChange={setOrderStatus}>
                  <SelectTrigger className="w-full sm:w-[170px] h-9">
                    <SelectValue placeholder="Filter status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Status</SelectItem>
                    <SelectItem value="PAID">Lunas</SelectItem>
                    <SelectItem value="PENDING">Menunggu</SelectItem>
                    <SelectItem value="CANCELED">Batal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              {ordersLoading ? (
                <div className="space-y-3">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="h-14 w-full rounded-xl" />
                  ))}
                </div>
              ) : orders.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <ShoppingCart className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Belum ada pesanan</p>
                  <p className="text-sm mt-1">
                    Pesanan akan muncul di sini saat pelanggan memesan via WhatsApp
                  </p>
                </div>
              ) : (
                <>
                  {/* Mobile Card View for Orders */}
                  <div className="md:hidden divide-y divide-border/60 rounded-xl border border-border/60">
                    {orders.map((order) => {
                      const isPaid = order.status === "PAID";
                      const netAmount = getOrderNetAmount(order);
                      return (
                        <div key={order.id} className="p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs text-muted-foreground">
                              #{order.id.slice(-8)}
                            </span>
                            <StatusBadge status={order.status} />
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {order.customerName && (
                                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-foreground truncate">
                                    <UserIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                    <span className="truncate">
                                      {order.customerName}
                                    </span>
                                  </span>
                                )}
                                {order.tableNumber && (
                                  <Badge
                                    variant="outline"
                                    className="text-[11px] font-medium bg-blue-600/10 text-blue-700 dark:text-blue-400 border-blue-600/20"
                                  >
                                    Meja {order.tableNumber}
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
                                <Phone className="h-3 w-3 shrink-0" />
                                <span className="truncate tabular-nums">
                                  +{order.customerPhone}
                                </span>
                              </div>
                            </div>
                            <span className="text-sm font-semibold tabular-nums shrink-0">
                              {formatCurrency(order.totalAmount)}
                            </span>
                          </div>
                          <div className="space-y-0.5 text-xs text-muted-foreground">
                            {order.items.map((item) => (
                              <div key={item.id}>
                                {item.product.name} x{item.quantity}
                              </div>
                            ))}
                          </div>

                          {/* MDR & Net Bank Payout Breakdown for PAID Orders */}
                          {isPaid && (
                            <div className="rounded-lg bg-muted/40 border border-border/60 p-2.5 space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-muted-foreground">
                                  Metode Bayar
                                </span>
                                <Badge variant="secondary" className="text-[11px] font-medium">
                                  {formatPaymentType(order.paymentType)}
                                </Badge>
                              </div>
                              <div className="flex items-center justify-between gap-2 tabular-nums">
                                <span className="text-muted-foreground">
                                  Potongan MDR
                                </span>
                                <span className="font-medium text-rose-600 dark:text-rose-400">
                                  -{formatCurrency(order.mdrFee || 0)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50 tabular-nums">
                                <span className="font-medium text-foreground">
                                  Net Bank Payout
                                </span>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                  {formatCurrency(netAmount)}
                                </span>
                              </div>
                            </div>
                          )}

                          <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                            <span>{formatDate(order.createdAt)}</span>
                            {order.paymentLink && (
                              <a
                                href={order.paymentLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline transition-colors"
                                aria-label="Buka link pembayaran"
                              >
                                <span>Link Pembayaran</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table View for Orders */}
                  <div className="hidden md:block rounded-xl border border-border/60 overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/30">
                          <TableHead className="font-semibold">Pesanan</TableHead>
                          <TableHead className="font-semibold">Pelanggan</TableHead>
                          <TableHead className="font-semibold">Produk</TableHead>
                          <TableHead className="font-semibold">Metode</TableHead>
                          <TableHead className="font-semibold text-right">
                            Gross
                          </TableHead>
                          <TableHead className="font-semibold text-right">
                            MDR
                          </TableHead>
                          <TableHead className="font-semibold text-right">
                            Net Payout
                          </TableHead>
                          <TableHead className="font-semibold">Status</TableHead>
                          <TableHead className="font-semibold">Waktu</TableHead>
                          <TableHead className="font-semibold"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orders.map((order) => {
                          const isPaid = order.status === "PAID";
                          const netAmount = getOrderNetAmount(order);
                          return (
                            <TableRow
                              key={order.id}
                              className="hover:bg-muted/20 transition-colors"
                            >
                              <TableCell className="font-mono text-xs whitespace-nowrap">
                                #{order.id.slice(-8)}
                              </TableCell>
                              <TableCell>
                                <div className="space-y-0.5">
                                  {(order.customerName || order.tableNumber) && (
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {order.customerName && (
                                        <span className="text-sm font-medium text-foreground">
                                          {order.customerName}
                                        </span>
                                      )}
                                      {order.tableNumber && (
                                        <Badge
                                          variant="outline"
                                          className="text-[11px] font-medium bg-blue-600/10 text-blue-700 dark:text-blue-400 border-blue-600/20"
                                        >
                                          Meja {order.tableNumber}
                                        </Badge>
                                      )}
                                    </div>
                                  )}
                                  <div className="flex items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                                    <Phone className="h-3 w-3" />
                                    <span className="text-xs tabular-nums">
                                      +{order.customerPhone}
                                    </span>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="space-y-0.5">
                                  {order.items.map((item) => (
                                    <div key={item.id} className="text-sm">
                                      {item.product.name} x{item.quantity}
                                    </div>
                                  ))}
                                </div>
                              </TableCell>
                              <TableCell>
                                {isPaid ? (
                                  <Badge
                                    variant="secondary"
                                    className="text-xs font-medium whitespace-nowrap"
                                  >
                                    {formatPaymentType(order.paymentType)}
                                  </Badge>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    -
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-right font-medium tabular-nums whitespace-nowrap">
                                {formatCurrency(order.totalAmount)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums whitespace-nowrap">
                                {isPaid ? (
                                  <span className="text-rose-600 dark:text-rose-400 font-medium">
                                    -{formatCurrency(order.mdrFee || 0)}
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    -
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-right tabular-nums whitespace-nowrap">
                                {isPaid ? (
                                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                    {formatCurrency(netAmount)}
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    -
                                  </span>
                                )}
                              </TableCell>
                              <TableCell>
                                <StatusBadge status={order.status} />
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                {formatDate(order.createdAt)}
                              </TableCell>
                              <TableCell>
                                {order.paymentLink && (
                                  <a
                                    href={order.paymentLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-600/10 transition-colors"
                                    aria-label={`Link pembayaran pesanan ${order.id.slice(-8)}`}
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                  </a>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Pagination */}
                  {orderTotalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 pt-4">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9"
                        onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                        disabled={orderPage <= 1}
                        aria-label="Halaman sebelumnya"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="text-sm text-muted-foreground px-4 tabular-nums">
                        Hal {orderPage} dari {orderTotalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9"
                        onClick={() =>
                          setOrderPage((p) => Math.min(orderTotalPages, p + 1))
                        }
                        disabled={orderPage >= orderTotalPages}
                        aria-label="Halaman berikutnya"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* =================== PRODUCTS TAB =================== */}
        {activeTab === "products" && (
          <Card className="shadow-xs border-border/60 rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg">Daftar Produk</CardTitle>
                  <CardDescription>
                    Produk yang ditampilkan di menu WhatsApp bot
                  </CardDescription>
                </div>
                <Button
                  className="bg-blue-600 hover:bg-blue-700 text-white h-9"
                  onClick={() => {
                    setEditingProduct(null);
                    setProductDialogOpen(true);
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Tambah Produk
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {productsLoading ? (
                <div className="space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <Skeleton key={i} className="h-14 w-full rounded-xl" />
                  ))}
                </div>
              ) : products.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Package className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Belum ada produk</p>
                  <p className="text-sm mt-1">
                    Tambahkan produk agar muncul di menu WhatsApp
                  </p>
                </div>
              ) : (
                <>
                  {/* Mobile Card View for Products */}
                  <div className="md:hidden divide-y divide-border/60 rounded-xl border border-border/60">
                    {products.map((product) => (
                      <div key={product.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-sm truncate">
                              {product.name}
                            </p>
                            <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                              {product.description || "-"}
                            </p>
                          </div>
                          <span className="font-semibold text-sm tabular-nums shrink-0">
                            {formatCurrency(product.price)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <Badge variant="secondary" className="text-xs">
                            {product._count.orderItems} pesanan
                          </Badge>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9"
                              onClick={() => handleToggleProduct(product)}
                              title={product.active ? "Nonaktifkan" : "Aktifkan"}
                              aria-label={
                                product.active
                                  ? `Nonaktifkan ${product.name}`
                                  : `Aktifkan ${product.name}`
                              }
                            >
                              {product.active ? (
                                <ToggleRight className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <ToggleLeft className="h-5 w-5 text-muted-foreground" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9"
                              onClick={() => {
                                setEditingProduct(product);
                                setProductDialogOpen(true);
                              }}
                              aria-label={`Edit ${product.name}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                              onClick={() => handleDeleteProduct(product.id)}
                              aria-label={`Hapus ${product.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table View for Products */}
                  <div className="hidden md:block rounded-xl border border-border/60 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/30">
                          <TableHead className="font-semibold">
                            Nama Produk
                          </TableHead>
                          <TableHead className="font-semibold">
                            Deskripsi
                          </TableHead>
                          <TableHead className="font-semibold text-right">
                            Harga
                          </TableHead>
                          <TableHead className="font-semibold text-center">
                            Pesanan
                          </TableHead>
                          <TableHead className="font-semibold text-center">
                            Status
                          </TableHead>
                          <TableHead className="font-semibold text-right">
                            Aksi
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {products.map((product) => (
                          <TableRow
                            key={product.id}
                            className="hover:bg-muted/20 transition-colors"
                          >
                            <TableCell className="font-medium">
                              {product.name}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">
                              {product.description || "-"}
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {formatCurrency(product.price)}
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge variant="secondary" className="tabular-nums">
                                {product._count.orderItems}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9"
                                onClick={() => handleToggleProduct(product)}
                                title={
                                  product.active ? "Nonaktifkan" : "Aktifkan"
                                }
                                aria-label={
                                  product.active
                                    ? `Nonaktifkan ${product.name}`
                                    : `Aktifkan ${product.name}`
                                }
                              >
                                {product.active ? (
                                  <ToggleRight className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <ToggleLeft className="h-6 w-6 text-muted-foreground" />
                                )}
                              </Button>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9"
                                  onClick={() => {
                                    setEditingProduct(product);
                                    setProductDialogOpen(true);
                                  }}
                                  aria-label={`Edit ${product.name}`}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                                  onClick={() => handleDeleteProduct(product.id)}
                                  aria-label={`Hapus ${product.name}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Product Dialog */}
      <ProductDialog
        open={productDialogOpen}
        onOpenChange={(v) => {
          setProductDialogOpen(v);
          if (!v) setEditingProduct(null);
        }}
        product={editingProduct}
        onSubmit={editingProduct ? handleUpdateProduct : handleCreateProduct}
      />
    </div>
  );
}
