"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Download, Maximize2, QrCode } from "lucide-react";

interface StoreQrCodeProps {
  url: string;
  storeCode: string;
  businessName?: string;
  compact?: boolean;
}

export function StoreQrCode({
  url,
  storeCode,
  businessName,
  compact = false,
}: StoreQrCodeProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [generating, setGenerating] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!url) {
      setQrDataUrl("");
      setGenerating(false);
      return;
    }

    setGenerating(true);
    QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#09090b",
        light: "#ffffff",
      },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setGenerating(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl("");
          setGenerating(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [url]);

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `qr-toko-${storeCode || "umkm"}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (generating) {
    return (
      <Skeleton
        className={
          compact ? "h-32 w-32 rounded-xl" : "h-36 w-36 rounded-xl"
        }
      />
    );
  }

  if (!qrDataUrl) {
    return (
      <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
        <QrCode className="h-8 w-8 opacity-45" />
        <span className="text-xs">QR belum tersedia</span>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="h-32 w-32 shrink-0 rounded-xl bg-white p-2 border border-border/60 shadow-xs flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qrDataUrl}
          alt={`QR Toko ${businessName || storeCode}`}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="group relative rounded-xl bg-white p-2 border border-border/60 shadow-xs overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-transform duration-150 hover:scale-[1.02]"
          aria-label={`Perbesar QR Toko ${businessName || storeCode}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrDataUrl}
            alt={`QR Toko ${businessName || storeCode}`}
            className="h-36 w-36 object-contain"
          />
        </button>

        <Badge
          variant="outline"
          className="font-mono text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
        >
          TOKO {storeCode}
        </Badge>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPreviewOpen(true)}
            className="h-8 px-3 text-xs gap-1.5"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Perbesar</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadPng}
            className="h-8 px-3 text-xs gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh PNG</span>
          </Button>
        </div>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              QR Toko {businessName || storeCode}
            </DialogTitle>
            <DialogDescription>
              Pelanggan cukup scan QR ini untuk langsung membuka katalog{" "}
              <span className="font-medium text-foreground">
                {businessName || storeCode}
              </span>{" "}
              di WhatsApp.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-3 py-3">
            <div className="rounded-2xl bg-white p-4 border border-border shadow-xs max-w-[280px] w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt={`QR Toko ${businessName || storeCode}`}
                className="w-full h-auto object-contain"
              />
            </div>
            <Badge
              variant="outline"
              className="font-mono text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
            >
              TOKO {storeCode}
            </Badge>
            <p className="text-xs font-mono text-muted-foreground break-all text-center px-2">
              {url}
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadPng}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              <span>Unduh PNG</span>
            </Button>
            <Button type="button" onClick={() => setPreviewOpen(false)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
