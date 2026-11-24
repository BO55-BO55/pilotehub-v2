import type { Metadata, Viewport } from "next";
import { SiteHeader } from "@/components/layout/site-header";
import { getI18n } from "@/i18n";
import { enabledLocales } from "@/i18n/config";
import { dmSans, notoSansArabic } from "../fonts";
import "../globals.css";

/** Every enabled language is prerendered; unknown locales never reach here (src/proxy.ts). */
export function generateStaticParams() {
  return enabledLocales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
    title: { default: t.meta.title, template: `%s · ${t.brand.name}` },
    description: t.meta.description,
    applicationName: t.brand.name,
  };
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const { locale, dir, t } = await getI18n();
  return (
    <html lang={locale} dir={dir} className={`${dmSans.variable} ${notoSansArabic.variable}`}>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-white focus:px-4 focus:py-3 focus:shadow-card"
        >
          {t.nav.skipToContent}
        </a>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
