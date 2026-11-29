"use client";

import { useState, useEffect } from "react";
import { Megaphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AnnouncementBanner() {
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const fetchAnnouncements = async () => {
      try {
        const res = await fetch("/api/announcements");
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const dismissed = localStorage.getItem(
            `dismissed_announcement_${data[0].id}`
          );
          if (!dismissed) {
            setAnnouncements(data);
          }
        }
      } catch (error) {
        console.error("Failed to fetch announcements", error);
      }
    };

    fetchAnnouncements();
  }, []);

  if (!isVisible || announcements.length === 0) return null;

  const current = announcements[0];

  const handleDismiss = () => {
    localStorage.setItem(`dismissed_announcement_${current.id}`, "true");
    setIsVisible(false);
  };

  return (
    <div className="bg-blue-600 px-4 py-2 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between gap-x-4 max-w-7xl mx-auto">
        <div className="flex items-center gap-x-3 min-w-0">
          <Megaphone
            className="h-4 w-4 text-white opacity-90 shrink-0"
            aria-hidden="true"
          />
          <p className="text-xs sm:text-sm font-medium text-white truncate">
            <strong className="mr-2">{current.title}</strong>
            <span className="opacity-90">{current.content}</span>
          </p>
        </div>
        <div className="flex shrink-0 justify-end">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-white hover:bg-blue-700 hover:text-white"
            onClick={handleDismiss}
            aria-label="Dismiss announcement"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
