// 1. We import global CSS styles (including Tailwind stylesheets).
import "~/styles/globals.css";

// 2. Metadata allows us to define the title, description, and icons of our webpage for search engines (SEO).
import { type Metadata } from "next";
// 3. We import the Geist font from Google Fonts to style our application's typography beautifully.
import { Geist } from "next/font/google";
// 4. We import our AuthProvider wrapper to make login states available on all pages.
import { AuthProvider } from "~/context/auth-context";
// 5. ThemeProvider manages dark mode and light mode preferences.
import { ThemeProvider } from "~/components/theme-provider";

export const metadata: Metadata = {
  title: "TaskFlow - Modern Task Management",
  description: "Manage your tasks effectively with real-time status and priority sorting.",
  icons: [{ rel: "icon", url: "/favicon.ico" }],
};

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

// 6. RootLayout wraps around all pages in our app.
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable}`} suppressHydrationWarning>
      <body className="antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 font-sans transition-colors duration-200">
        {/* ThemeProvider shares dark/light mode configurations */}
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {/* AuthProvider makes user session information available to any child component */}
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

