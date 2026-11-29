"use client";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Zap } from "lucide-react";

export default function FeatureFlags() {
  const [flags, setFlags] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchFlags = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/features");
      const data = await res.json();
      setFlags(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Failed to load feature flags");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFlags();
  }, []);

  const toggleFlag = async (id: string, currentStatus: boolean) => {
    try {
      const res = await fetch("/api/admin/features", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, enabled: !currentStatus }),
      });

      if (!res.ok) throw new Error("Failed to update");
      toast.success("Feature flag updated");
      fetchFlags();
    } catch {
      toast.error("Failed to update feature flag");
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48 mb-6" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          Feature Flags
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base mt-1">
          Dynamically enable or disable application features.
        </p>
      </div>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            Active Features
          </CardTitle>
          <CardDescription>
            Changes apply globally to all users immediately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-1 divide-y divide-border/60">
            {flags.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                <p className="text-sm">No feature flags configured.</p>
              </div>
            ) : (
              flags.map((flag) => (
                <div
                  key={flag.id}
                  className="py-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <h3 className="font-medium text-base">{flag.name}</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {flag.description}
                    </p>
                    <code className="text-xs bg-muted px-1.5 py-0.5 rounded mt-2 inline-block text-foreground/80">
                      {flag.key}
                    </code>
                  </div>
                  <Switch
                    checked={flag.enabled}
                    onCheckedChange={() => toggleFlag(flag.id, flag.enabled)}
                    aria-label={`Toggle ${flag.name}`}
                  />
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
