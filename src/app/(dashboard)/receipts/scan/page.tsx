"use client";

import { useState, useRef } from "react";
import { ParsedReceipt } from "@/services/ai/receipt";
import { ReceiptReview } from "@/components/receipts/receipt-review";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UploadCloud, FileImage, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function ScanReceiptPage() {
  const [file, setFile] = useState<File | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedReceipt | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      const validTypes = ["image/jpeg", "image/png", "application/pdf"];

      if (!validTypes.includes(droppedFile.type)) {
        toast.error("Unsupported file type. Use JPG, PNG, or PDF.");
        return;
      }

      setFile(droppedFile);
    }
  };

  const handleScan = async () => {
    if (!file) return;

    setIsScanning(true);
    setParsedData(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/ai/receipt", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to scan receipt");
      }

      const data = await response.json();
      setParsedData(data);
      toast.success("Receipt scanned successfully!");
    } catch (error: unknown) {
      if (error instanceof Error) {
        toast.error(error.message || "An unexpected error occurred");
      } else {
        toast.error("An unexpected error occurred");
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setParsedData(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="flex flex-col min-h-full">
      <div className="flex-1 w-full mx-auto max-w-4xl p-4 sm:p-6 space-y-6 animate-fade-in">
        {!parsedData ? (
          <Card className="border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="bg-muted/30 border-b border-border/60">
              <CardTitle>Upload Receipt</CardTitle>
              <CardDescription>
                We support JPG, PNG, and PDF up to 5MB.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <div
                className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 sm:p-12 text-center transition-colors ${
                  isDragging
                    ? "border-blue-600 bg-blue-500/5"
                    : file
                    ? "border-blue-500/50 bg-muted/20"
                    : "border-border/60 hover:border-border hover:bg-muted/30"
                }`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/jpeg,image/png,application/pdf"
                  className="hidden"
                />

                {isScanning ? (
                  <div className="flex flex-col items-center gap-4 text-blue-600 dark:text-blue-400">
                    <div className="relative">
                      <div className="absolute inset-0 animate-ping rounded-full bg-blue-500/20" />
                      <Loader2 className="h-12 w-12 animate-spin relative z-10" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-lg">
                        Scanning receipt image...
                      </p>
                      <p className="text-sm text-muted-foreground">
                        This usually takes about 3-5 seconds
                      </p>
                    </div>
                  </div>
                ) : file ? (
                  <div className="flex flex-col items-center gap-4">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400">
                      <FileImage className="h-8 w-8" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-base sm:text-lg text-foreground break-all">
                        {file.name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-3 mt-4">
                      <Button variant="outline" onClick={handleReset}>
                        Choose Another
                      </Button>
                      <Button
                        onClick={handleScan}
                        className="bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <UploadCloud className="mr-2 h-4 w-4" />
                        Scan Receipt
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    className="flex flex-col items-center gap-4 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg p-2"
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                  >
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors">
                      <UploadCloud className="h-8 w-8" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-base sm:text-lg">
                        Click or drag file to this area to upload
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Please upload a clear, legible image
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      className="mt-2 pointer-events-none"
                    >
                      Select File
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="bg-blue-500/5 border-b border-border/60">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle>Review Receipt</CardTitle>
                  <CardDescription>
                    Verify the extracted data before saving
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 bg-background px-3 py-1.5 rounded-full border border-border/60 text-sm w-fit">
                  <span className="text-muted-foreground">Confidence:</span>
                  <span
                    className={`font-semibold ${
                      parsedData.confidence > 0.8
                        ? "text-emerald-500"
                        : parsedData.confidence > 0.5
                        ? "text-amber-500"
                        : "text-rose-500"
                    }`}
                  >
                    {Math.round(parsedData.confidence * 100)}%
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <ReceiptReview initialData={parsedData} onCancel={handleReset} />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
