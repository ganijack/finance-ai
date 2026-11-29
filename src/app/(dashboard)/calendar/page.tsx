"use client";

import { useState, useEffect } from "react";
import {
  format as formatDateFns,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  isToday,
} from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Receipt,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrency } from "@/components/providers/currency-provider";

export default function CalendarPage() {
  const { format: formatCurrency } = useCurrency();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  const fetchExpenses = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        "/api/expenses?sortField=date&sortOrder=desc&limit=1000"
      );
      const data = await res.json();
      setExpenses(Array.isArray(data.expenses) ? data.expenses : []);
    } catch {
      console.error("Failed to load expenses");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, []);

  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const getDayExpenses = (day: Date) => {
    return expenses.filter((e) => isSameDay(new Date(e.date), day));
  };

  const selectedExpenses = getDayExpenses(selectedDate);
  const selectedTotal = selectedExpenses.reduce((sum, e) => sum + e.amount, 0);

  if (loading) {
    return (
      <div className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto w-full">
        <Skeleton className="h-10 w-48 mb-6" />
        <Skeleton className="h-[520px] w-full" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto w-full animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Calendar View
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base mt-1">
            Visualize your spending patterns across the month.
          </p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={prevMonth}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-base sm:text-lg font-semibold min-w-[140px] text-center">
            {formatDateFns(currentDate, "MMMM yyyy")}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={nextMonth}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 shadow-sm border-border/60">
          <CardContent className="p-3 sm:p-6">
            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                <div
                  key={day}
                  className="text-center text-xs sm:text-sm font-medium text-muted-foreground py-1.5"
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {Array.from({ length: monthStart.getDay() }).map((_, i) => (
                <div
                  key={`pad-start-${i}`}
                  className="h-16 sm:h-24 rounded-lg bg-muted/10 border border-dashed border-border/20"
                />
              ))}

              {days.map((day) => {
                const dayExpenses = getDayExpenses(day);
                const isSelected = isSameDay(day, selectedDate);
                const hasExpenses = dayExpenses.length > 0;
                const daySum = dayExpenses.reduce(
                  (sum, e) => sum + e.amount,
                  0
                );

                return (
                  <button
                    type="button"
                    key={day.toString()}
                    onClick={() => setSelectedDate(day)}
                    className={`h-16 sm:h-24 rounded-lg p-1.5 sm:p-2 border text-left transition-colors flex flex-col justify-between overflow-hidden ${
                      isSelected
                        ? "border-blue-600 bg-blue-500/5 ring-1 ring-blue-600"
                        : "border-border/50 hover:border-blue-500/50 hover:bg-muted/30"
                    } ${isToday(day) && !isSelected ? "bg-muted/60" : ""}`}
                    aria-label={formatDateFns(day, "MMMM d, yyyy")}
                  >
                    <div className="flex justify-between items-start w-full">
                      <span
                        className={`text-xs sm:text-sm font-medium ${
                          isToday(day)
                            ? "bg-blue-600 text-white w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center"
                            : ""
                        }`}
                      >
                        {formatDateFns(day, "d")}
                      </span>
                      {hasExpenses && (
                        <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-rose-500 shrink-0" />
                      )}
                    </div>
                    {hasExpenses && (
                      <div className="mt-auto text-[10px] sm:text-xs font-semibold text-rose-600 dark:text-rose-400 truncate w-full tabular-nums">
                        {formatCurrency(daySum)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Selected Day Details */}
        <Card className="lg:col-span-1 shadow-sm border-border/60 h-fit lg:sticky lg:top-24">
          <CardContent className="p-4 sm:p-6">
            <h3 className="text-xl font-bold mb-1">
              {formatDateFns(selectedDate, "EEEE")}
            </h3>
            <p className="text-muted-foreground text-sm mb-6">
              {formatDateFns(selectedDate, "MMMM d, yyyy")}
            </p>

            <div className="bg-muted/30 p-4 rounded-xl mb-6 flex justify-between items-center gap-2">
              <span className="font-medium text-sm text-muted-foreground">
                Total Daily Spent
              </span>
              <span className="text-lg sm:text-xl font-bold tabular-nums">
                {formatCurrency(selectedTotal)}
              </span>
            </div>

            <h4 className="font-semibold text-sm mb-4 border-b border-border/60 pb-2">
              Transactions ({selectedExpenses.length})
            </h4>

            <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
              {selectedExpenses.length === 0 ? (
                <div className="text-center py-10">
                  <CalendarIcon className="h-10 w-10 text-muted-foreground opacity-20 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">
                    No expenses recorded for this day.
                  </p>
                </div>
              ) : (
                selectedExpenses.map((expense) => (
                  <div
                    key={expense.id}
                    className="flex justify-between items-center gap-2 bg-card"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="bg-blue-500/10 p-2 rounded-full shrink-0">
                        <Receipt className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">
                          {expense.title}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {expense.category}
                        </p>
                      </div>
                    </div>
                    <span className="font-semibold text-sm shrink-0 pl-2 tabular-nums">
                      {formatCurrency(expense.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
