"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDateShort } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Receipt, FileText, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useCurrency } from "@/components/providers/currency-provider";

type ReceiptWithExpenses = {
  id: string;
  store: string | null;
  date: string | Date | null;
  total: number | null;
  status: string;
  expenses: { id: string }[];
};

export default function ReceiptsPage() {
  const { format } = useCurrency();
  const [receipts, setReceipts] = useState<ReceiptWithExpenses[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchReceipts = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/receipts?limit=50");
      if (response.ok) {
        const { data } = await response.json();
        setReceipts(data || []);
      }
    } catch (error) {
      console.error("Failed to fetch receipts:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReceipts();
  }, []);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (
      !confirm(
        "Are you sure you want to delete this receipt and all its extracted expenses?"
      )
    )
      return;

    try {
      const res = await fetch(`/api/receipts/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Receipt deleted successfully");
        setReceipts((prev) => prev.filter((r) => r.id !== id));
      } else {
        toast.error("Failed to delete receipt");
      }
    } catch {
      toast.error("Failed to delete receipt");
    }
  };

  return (
    <div className="p-4 sm:p-6 mx-auto max-w-6xl w-full space-y-6 animate-fade-in">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Receipt History
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base mt-1">
            View all processed receipts and their extracted items.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={fetchReceipts}
            disabled={loading}
            className="h-9 w-9"
            aria-label="Refresh receipts"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button asChild className="bg-blue-600 hover:bg-blue-700 text-white">
            <Link href="/receipts/scan">
              <Plus className="mr-2 h-4 w-4" />
              Scan New Receipt
            </Link>
          </Button>
        </div>
      </div>

      <Card className="border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/30 border-b border-border/60">
          <CardTitle>Recent Receipts</CardTitle>
          <CardDescription>
            Your recently scanned and processed receipts.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : receipts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center text-muted-foreground">
              <Receipt className="h-12 w-12 mb-4 opacity-20" />
              <p>No receipts found</p>
              <Button variant="link" asChild className="mt-2">
                <Link href="/receipts/scan">Scan your first receipt</Link>
              </Button>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-border/60">
                {receipts.map((receipt) => (
                  <div
                    key={receipt.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">
                          {receipt.store || "Unknown Store"}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                          <span>
                            {receipt.date
                              ? formatDateShort(receipt.date)
                              : "Unknown Date"}
                          </span>
                          <span>•</span>
                          <span>{receipt.expenses?.length || 0} items</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums">
                          {format(receipt.total || 0)}
                        </p>
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                        >
                          {receipt.status}
                        </Badge>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 text-muted-foreground hover:text-destructive"
                        onClick={(e) => handleDelete(receipt.id, e)}
                        aria-label={`Delete receipt from ${
                          receipt.store || "store"
                        }`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <TableHead className="w-[180px]">Date</TableHead>
                      <TableHead>Store</TableHead>
                      <TableHead>Items Count</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="w-[60px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {receipts.map((receipt) => (
                      <TableRow
                        key={receipt.id}
                        className="group hover:bg-muted/50"
                      >
                        <TableCell className="font-medium">
                          {receipt.date
                            ? formatDateShort(receipt.date)
                            : "Unknown Date"}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400">
                              <FileText className="h-4 w-4" />
                            </div>
                            {receipt.store || "Unknown Store"}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {receipt.expenses?.length || 0} items
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                          >
                            {receipt.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {format(receipt.total || 0)}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-muted-foreground hover:text-destructive"
                            onClick={(e) => handleDelete(receipt.id, e)}
                            aria-label={`Delete receipt from ${
                              receipt.store || "store"
                            }`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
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
    </div>
  );
}
