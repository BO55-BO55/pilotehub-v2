import { afterEach, describe, expect, it, vi } from "vitest";
import { cn, formatBytes, slugify } from "@/lib/utils";
import { directionOf, isLocale } from "@/i18n/config";

vi.mock("server-only", () => ({}));

describe("utils", () => {
  it("joins class names and skips falsy values", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });

  it("formats bytes per locale", () => {
    expect(formatBytes(412 * 1024, "en")).toBe("412 KB");
    expect(formatBytes(412 * 1024, "fr")).toBe("412 Ko");
    expect(formatBytes(900, "en")).toBe("900 B");
  });

  it("slugifies Latin and keeps Arabic letters", () => {
    expect(slugify("Devoir de contrôle n°2 — Fonctions")).toBe("devoir-de-controle-n-2-fonctions");
    expect(slugify("محور العمل")).toBe("محور-العمل");
  });
});

describe("i18n config", () => {
  it("uses rtl only for Arabic", () => {
    expect(directionOf("ar")).toBe("rtl");
    expect(directionOf("en")).toBe("ltr");
    expect(isLocale("fr")).toBe(true);
    expect(isLocale("de")).toBe(false);
  });
});

describe("env validation", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
    vi.resetModules();
  });

  it("reports missing Supabase configuration", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const env = await import("@/lib/env");
    expect(env.isSupabaseConfigured()).toBe(false);
    expect(() => env.getPublicEnv()).toThrow(env.MissingConfigurationError);
  });

  it("accepts a valid configuration", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefgh.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0123456789abcdef";
    const env = await import("@/lib/env");
    expect(env.isSupabaseConfigured()).toBe(true);
    expect(env.getPublicEnv().NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  });
});

describe("safeNextPath", () => {
  it("only allows same-site relative paths", async () => {
    vi.doMock("@/lib/supabase/server", () => ({}));
    vi.doMock("next/navigation", () => ({ redirect: vi.fn() }));
    const { safeNextPath } = await import("@/lib/auth/session");
    expect(safeNextPath("/library")).toBe("/library");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("/\\evil")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});
