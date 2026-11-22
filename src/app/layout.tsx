import type { Metadata, Viewport } from "next";
import { SiteHeader } from "@/components/layout/site-header";
import { getDictionary, getLocaleSettings } from "@/i18n";
import { dmSans, notoSansArabic } from "./fonts";
import "./globals.css";

const t = getDictionary();

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: `${t.brand.name} — courses, exercises and exams`, template: `%s · ${t.brand.name}` },
  description: t.home.lead,
  applicationName: t.brand.name,
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const { locale, dir } = getLocaleSettings();
  return (
    <html lang={locale} dir={dir} className={`${dmSans.variable} ${notoSansArabic.variable}`}>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-white focus:px-4 focus:py-3 focus:shadow-card"
        >
          Skip to content
        </a>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
