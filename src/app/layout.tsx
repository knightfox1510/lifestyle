import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "@fontsource/bricolage-grotesque/latin-700.css";
import "@fontsource/bricolage-grotesque/latin-800.css";
import "@fontsource/mukta/devanagari-400.css";
import "@fontsource/mukta/devanagari-500.css";
import "@fontsource/mukta/devanagari-600.css";
import { ServiceWorker } from "@/components/service-worker";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { isLang, LANG_COOKIE } from "@/lib/i18n/core";
import "./globals.css";
import { LOOK_ACCOUNT_COOKIE, LOOK_DEVICE_COOKIE, resolveLook } from "@/lib/looks";
import { THEME_COOKIE } from "@/lib/theme";

export const metadata: Metadata = {
  // Absolute URLs for the social preview image etc.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "Daybeat", template: "%s · Daybeat" },
  description: "Household and partner lifestyle tracker: health, food, routines and more.",
  applicationName: "Daybeat",
  appleWebApp: { capable: true, title: "Daybeat", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    title: "Daybeat",
    description: "Health, food & home, together.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Daybeat: health, food & home, together." }],
  },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = (await cookies()).get(THEME_COOKIE)?.value;
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: theme === "light" ? "#f3eee3" : theme === "dark" ? "#14120f" : [
      { media: "(prefers-color-scheme: light)", color: "#f3eee3" },
      { media: "(prefers-color-scheme: dark)", color: "#14120f" },
    ],
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const jar = await cookies();
  const c = jar.get(LANG_COOKIE)?.value;
  const theme = jar.get(THEME_COOKIE)?.value;
  // This device's look, else the account's (both cookies), so the first paint already has it.
  const look = resolveLook(jar.get(LOOK_DEVICE_COOKIE)?.value, jar.get(LOOK_ACCOUNT_COOKIE)?.value);
  return (
    <html lang={isLang(c) ? c : "en"} data-theme={theme === "light" || theme === "dark" ? theme : undefined} data-look={look} className={`h-full antialiased ${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-full font-sans">
        {children}
        <ServiceWorker />
        {/* Real load times from your own phone (Vercel Speed Insights; no personal data). */}
        {process.env.VERCEL ? <SpeedInsights /> : null}
      </body>
    </html>
  );
}
