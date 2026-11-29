"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { MotionConfig } from "framer-motion";

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider {...props}>
      <MotionConfig
        reducedMotion="user"
        transition={{ type: "spring", bounce: 0, duration: 0.4 }}
      >
        {children}
      </MotionConfig>
    </NextThemesProvider>
  );
}
