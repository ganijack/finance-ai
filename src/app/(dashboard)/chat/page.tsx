"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Bot, Send, User, MessageSquare } from "lucide-react";
import { toast } from "sonner";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      role: "assistant",
      content:
        "Hi there! I'm your financial assistant. I've analyzed your transaction history. Ask me anything about your spending, trends, or specific purchases.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMsg.content }),
      });

      if (!response.ok) {
        throw new Error("Failed to get response");
      }

      const data = await response.json();

      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.response || "Sorry, I couldn't process that.",
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (error) {
      toast.error("Failed to connect to assistant. Please try again.");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 mx-auto max-w-4xl w-full h-[calc(100dvh-4.5rem)] flex flex-col animate-fade-in">
      <div className="mb-4 shrink-0">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
          <MessageSquare className="h-6 w-6 sm:h-7 sm:w-7 text-blue-600 dark:text-blue-400" />
          Ask AI
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base mt-1">
          Chat securely about your personal financial data.
        </p>
      </div>

      <Card className="flex-1 min-h-0 border-border/60 shadow-sm overflow-hidden flex flex-col bg-card">
        <div className="flex-1 p-3 sm:p-4 overflow-y-auto" ref={scrollRef}>
          <div className="flex flex-col gap-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2.5 sm:gap-3 max-w-[90%] sm:max-w-[85%] ${
                  msg.role === "user"
                    ? "self-end flex-row-reverse"
                    : "self-start"
                }`}
              >
                <div
                  className={`flex items-center justify-center rounded-full h-8 w-8 shrink-0 ${
                    msg.role === "assistant"
                      ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                      : "bg-muted"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <Bot className="h-4.5 w-4.5" />
                  ) : (
                    <User className="h-4.5 w-4.5" />
                  )}
                </div>
                <div
                  className={`rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-sm break-words ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white rounded-tr-sm"
                      : "bg-muted rounded-tl-sm prose prose-sm dark:prose-invert max-w-none"
                  }`}
                >
                  {msg.content.split("\n").map((line, i, arr) => (
                    <span key={i}>
                      {line}
                      {i !== arr.length - 1 && <br />}
                    </span>
                  ))}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-3 max-w-[85%] self-start">
                <div className="flex items-center justify-center rounded-full h-8 w-8 shrink-0 bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Bot className="h-4.5 w-4.5" />
                </div>
                <div className="rounded-2xl px-4 py-3 text-sm bg-muted rounded-tl-sm flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" />
                  <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce [animation-delay:-0.3s]" />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="p-3 sm:p-4 border-t border-border/60 bg-background/60 pb-safe shrink-0">
          <form onSubmit={handleSend} className="flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="E.g., How much did I spend on food this month?"
              className="flex-1 rounded-full bg-background"
              disabled={isLoading}
            />
            <Button
              type="submit"
              size="icon"
              className="h-9 w-9 rounded-full bg-blue-600 hover:bg-blue-700 text-white shrink-0"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
          <p className="text-[11px] text-center text-muted-foreground mt-2">
            Responses are generated from your recorded transactions. Verify
            important figures.
          </p>
        </div>
      </Card>
    </div>
  );
}
