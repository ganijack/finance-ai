"use client";

import { usePathname } from "next/navigation";
import { Topbar } from "./topbar";

const routeConfig: Record<string, { title: string; description?: string }> = {
  "/dashboard": {
    title: "Dashboard",
    description: "Your financial overview at a glance",
  },
  "/ai": { title: "AI Input", description: "Interact with FinanceAI" },
  "/receipts": {
    title: "Receipts",
    description: "Manage your scanned receipts",
  },
  "/receipts/scan": {
    title: "Receipt Scanner",
    description: "Upload and extract receipt items automatically",
  },
  "/expenses": {
    title: "Expenses",
    description: "View and manage all your expenses",
  },
  "/all-transactions": {
    title: "All Transactions",
    description: "Track your spending habits",
  },
  "/calendar": {
    title: "Calendar",
    description: "View your expenses over time",
  },
  "/insights": {
    title: "AI Insights",
    description: "Personalized financial recommendations",
  },
  "/chat": {
    title: "Ask AI",
    description: "Chat with your financial assistant",
  },
  "/analytics": {
    title: "Analytics",
    description: "Deep dive into your financial data",
  },
  "/reports": {
    title: "Financial Reports",
    description: "Bankable UMKM Income Statement, Cash Flow, and Weekly Advisor",
  },
  "/wa-commerce": {
    title: "WA Commerce",
    description: "Manage products, orders, and WhatsApp catalog",
  },
  "/wa-commerce/edit": {
    title: "Edit Usaha",
    description: "Atur profil UMKM, tarif MDR payment gateway, dan penasihat mingguan",
  },
  "/settings": {
    title: "Settings",
    description: "Manage your account preferences",
  },
  "/settings/profile": {
    title: "Edit Profile",
    description: "Update your personal information",
  },
  "/admin/dashboard": {
    title: "Admin Panel",
    description: "Manage the FinanceAI platform",
  },
  "/feedback": {
    title: "Feedback",
    description: "Share your thoughts on FinanceAI",
  },
};

export function DashboardHeader({ isAdmin }: { isAdmin?: boolean }) {
  const pathname = usePathname();
  const config = routeConfig[pathname] || {
    title: "Dashboard",
    description: "FinanceAI",
  };

  return (
    <div className="print:hidden">
      <Topbar
        title={config.title}
        description={config.description}
        isAdmin={isAdmin}
      />
    </div>
  );
}
