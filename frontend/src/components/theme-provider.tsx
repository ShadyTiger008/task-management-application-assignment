// 1. "use client" ensures this component runs on the user's browser, enabling dynamic theme rendering (dark vs light mode).
"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";

// 2. The ThemeProvider wraps our whole application in `layout.tsx` to share theme state globally.
// This allows children components to use hooks like `useTheme()` to toggle styles dynamically.
export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  // 3. Render NextThemesProvider which handles reading client theme settings from localStorage,
  // and dynamically updates class/data attributes on the HTML body.
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}
