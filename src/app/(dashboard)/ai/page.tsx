"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Send, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { AiReview } from "@/components/ai/ai-review";
import { ParsedExpense } from "@/services/ai/parser";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AIInputPage() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [parsedExpenses, setParsedExpenses] = useState<ParsedExpense[] | null>(
    null
  );

  const handleAnalyze = async () => {
    if (!input.trim()) return;

    setLoading(true);
    try {
      const response = await fetch("/api/ai/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: input }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to analyze text");
      }

      setParsedExpenses(data);

      const lowConfidence = data.some(
        (item: ParsedExpense) => item.confidence < 0.6
      );
      if (lowConfidence) {
        toast.warning(
          "Low confidence parsing. Please double check the fields."
        );
      } else {
        toast.success(`Successfully analyzed ${data.length} expenses!`);
      }
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : "Failed to analyze input";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSuccess = () => {
    setInput("");
    setParsedExpenses(null);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-3xl mx-auto w-full">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          AI Expense Input
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base mt-1.5">
          Describe your expenses naturally and review the structured items
          before saving.
        </p>
      </div>

      {!parsedExpenses ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-border/60 bg-card p-4 sm:p-6 shadow-sm"
        >
          <div className="space-y-3">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='e.g. "I bought coffee at Starbucks for 45k this morning and lunch for 60k"'
              className="w-full min-h-[150px] p-4 rounded-xl border border-border bg-background/50 text-base resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all placeholder:text-muted-foreground/60"
              disabled={loading}
            />

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                Powered by Gemini
              </span>
              <Button
                onClick={handleAnalyze}
                disabled={loading || !input.trim()}
                className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Send className="mr-2 h-4 w-4" />
                    Analyze
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Suggestion Chips */}
          <div className="mt-5 pt-4 border-t border-border/60 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground py-1 mr-1">
              Try saying:
            </span>
            {[
              "Netflix subscription 65000",
              "Grab to campus 42k",
              "Beli nasi padang 25 ribu",
            ].map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setInput(suggestion)}
                className="text-xs px-3 py-1.5 min-h-8 rounded-full border border-border bg-background hover:bg-accent hover:border-blue-500/30 transition-colors select-none touch-manipulation active:scale-[0.98]"
              >
                &quot;{suggestion}&quot;
              </button>
            ))}
          </div>
        </motion.div>
      ) : (
        <Card className="border-border/60 shadow-sm overflow-hidden animate-in fade-in slide-in-from-bottom-4">
          <CardHeader className="bg-blue-500/5 border-b border-border/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle>Review Parsed Expenses</CardTitle>
                <CardDescription>
                  Verify the extracted data before saving
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 bg-background px-3 py-1.5 rounded-full border border-border/60 text-sm w-fit">
                <span className="text-muted-foreground">Confidence:</span>
                <span
                  className={`font-semibold ${
                    parsedExpenses.some((i) => i.confidence > 0.8)
                      ? "text-emerald-500"
                      : parsedExpenses.some((i) => i.confidence > 0.5)
                      ? "text-amber-500"
                      : "text-rose-500"
                  }`}
                >
                  High
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-6">
            <AiReview
              initialData={parsedExpenses}
              onCancel={() => setParsedExpenses(null)}
              onSuccess={handleSuccess}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
