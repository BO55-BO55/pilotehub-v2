import localFont from "next/font/local";

/**
 * Self-hosted fonts (SIL Open Font License, see ./fonts/LICENSE-*.txt).
 * Self-hosting avoids a runtime dependency on Google Fonts and keeps
 * students' requests on our own domain.
 */
export const dmSans = localFont({
  src: [
    { path: "./fonts/dm-sans-latin-wght-normal.woff2", weight: "100 1000", style: "normal" },
    { path: "./fonts/dm-sans-latin-ext-wght-normal.woff2", weight: "100 1000", style: "normal" },
  ],
  variable: "--font-dm-sans",
  display: "swap",
});

export const notoSansArabic = localFont({
  src: [{ path: "./fonts/noto-sans-arabic-arabic-wght-normal.woff2", weight: "100 900", style: "normal" }],
  variable: "--font-noto-arabic",
  display: "swap",
  preload: false,
});
