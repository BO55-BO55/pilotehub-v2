import { describe, expect, it } from "vitest";
import { defaultLocale, directionOf, enabledLocales, isEnabledLocale } from "@/i18n/config";
import { dictionaryFor } from "@/i18n/dictionary";
import { en } from "@/i18n/dictionaries/en";
import { fr } from "@/i18n/dictionaries/fr";
import { localePath, preferredLocale, splitLocale, switchLocalePath } from "@/i18n/paths";
import { sectionOf } from "@/components/layout/nav-sections";
import { fill } from "@/lib/utils";
import { GRADE_NAMES, gradeName } from "@/lib/catalogue/taxonomy-names.mjs";

/** Shape of a dictionary: every key path with the type of its value (function, string, object). */
function shape(value: unknown, prefix = ""): string[] {
  if (typeof value === "function") return [`${prefix}()`];
  if (typeof value === "string") return [`${prefix}:string`];
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .flatMap(([key, inner]) => shape(inner, prefix ? `${prefix}.${key}` : key))
      .sort();
  }
  return [`${prefix}:${typeof value}`];
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value as object).flatMap(strings);
  return [];
}

describe("languages", () => {
  it("makes French the default and English the second language", () => {
    expect(defaultLocale).toBe("fr");
    expect([...enabledLocales]).toEqual(["fr", "en"]);
    expect(isEnabledLocale("fr")).toBe(true);
    expect(isEnabledLocale("en")).toBe(true);
    expect(isEnabledLocale("ar")).toBe(false); // planned, no dictionary yet
    expect(isEnabledLocale("de")).toBe(false);
    expect(directionOf("fr")).toBe("ltr");
    expect(directionOf("ar")).toBe("rtl");
  });

  it("gives French and English dictionaries exactly the same keys", () => {
    expect(shape(fr)).toEqual(shape(en));
  });

  it("has no empty strings, and French is really French", () => {
    for (const text of [...strings(fr), ...strings(en)]) expect(text.trim().length).toBeGreaterThan(0);
    expect(fr.nav.home).toBe("Accueil");
    // The English interface must not keep the French tab names of the Figma file.
    expect(en.nav.home).toBe("Home");
    expect(en.nav.explore).toBe("Explore");
    expect(en.states.backHome).not.toMatch(/accueil/i);
    expect(fr.exams.terms[1]).toBe("1er trimestre");
    expect(fr.categories.exams.label).toBe("Examens");
    expect(en.categories.exams.label).toBe("Exams");
    // Parameterised strings used by client components keep their placeholders in both languages.
    for (const dictionary of [fr, en]) {
      expect(dictionary.reader.pageStatus).toContain("{page}");
      expect(dictionary.reader.pageStatus).toContain("{total}");
      expect(dictionary.reader.zoomStatus).toContain("{percent}");
      expect(dictionary.reader.pageTotal).toContain("{total}");
    }
  });

  it("labels every trimester and the two main exam types in both languages", () => {
    for (const dictionary of [fr, en]) {
      for (const term of [1, 2, 3]) {
        expect(dictionary.exams.terms[term]).toBeTruthy();
        expect(dictionary.exams.termsShort[term]).toBeTruthy();
      }
      expect(dictionary.exams.types.devoir_controle).toBeTruthy();
      expect(dictionary.exams.types.devoir_synthese).toBeTruthy();
    }
  });

  it("returns the dictionary of a locale, falling back to French for one without a dictionary", () => {
    expect(dictionaryFor("fr")).toBe(fr);
    expect(dictionaryFor("en")).toBe(en);
    expect(dictionaryFor("ar")).toBe(fr);
  });

  it("names every language in itself, for the switcher", () => {
    for (const dictionary of [fr, en]) {
      expect(dictionary.lang.names).toEqual({ fr: "Français", en: "English" });
      expect(dictionary.lang.short).toEqual({ fr: "FR", en: "EN" });
    }
  });

  it("fills {placeholders} in translated templates", () => {
    expect(fill(fr.reader.pageStatus, { page: 2, total: 4 })).toBe("Page 2 sur 4");
    expect(fill(en.reader.pageStatus, { page: 2, total: 4 })).toBe("Page 2 of 4");
    expect(fill("{a} {missing}", { a: 1 })).toBe("1 {missing}");
  });
});

describe("language in URLs", () => {
  it("adds the language prefix to internal paths", () => {
    expect(localePath("fr", "/")).toBe("/fr");
    expect(localePath("en", "/explorer")).toBe("/en/explorer");
    expect(localePath("fr", "/explorer/freshman?level=secondaire")).toBe("/fr/explorer/freshman?level=secondaire");
    expect(localePath("en", "/?x=1")).toBe("/en?x=1");
    expect(() => localePath("fr", "explorer")).toThrow();
  });

  it("splits a prefixed path", () => {
    expect(splitLocale("/fr")).toEqual({ locale: "fr", rest: "/" });
    expect(splitLocale("/en/explorer/x")).toEqual({ locale: "en", rest: "/explorer/x" });
    expect(splitLocale("/explorer")).toEqual({ locale: null, rest: "/explorer" });
    expect(splitLocale("/ar/explorer")).toEqual({ locale: null, rest: "/ar/explorer" });
    expect(splitLocale("/frx/explorer")).toEqual({ locale: null, rest: "/frx/explorer" });
  });

  it("switches the same page to the other language", () => {
    expect(switchLocalePath("/fr/explorer/freshman/math/exams", "en")).toBe("/en/explorer/freshman/math/exams");
    expect(switchLocalePath("/en", "fr")).toBe("/fr");
    expect(switchLocalePath("/en/documents/abc/read", "fr")).toBe("/fr/documents/abc/read");
  });

  it("sends a visitor without a language in the URL to their saved language, else French", () => {
    expect(preferredLocale(undefined)).toBe("fr");
    expect(preferredLocale("en")).toBe("en");
    expect(preferredLocale("fr")).toBe("fr");
    expect(preferredLocale("de")).toBe("fr");
    expect(preferredLocale("ar")).toBe("fr");
  });

  it("maps URLs to navigation sections whatever the language", () => {
    expect(sectionOf("/fr")).toBe("home");
    expect(sectionOf("/en")).toBe("home");
    expect(sectionOf("/fr/explorer/freshman/math")).toBe("explore");
    expect(sectionOf("/en/documents/abc/read")).toBe("explore");
    expect(sectionOf("/fr/search")).toBe("explore");
    expect(sectionOf("/en/faq")).toBe("faq");
    expect(sectionOf("/fr/inconnu")).toBeNull();
  });
});

describe("Tunisian grade names", () => {
  it("names the secondary grades 1ère, 2ème, 3ème and Bac", () => {
    expect(gradeName("1s", "fr")).toBe("1ère année");
    expect(gradeName("2s", "fr")).toBe("2ème année");
    expect(gradeName("3s", "fr")).toBe("3ème année");
    expect(gradeName("4s", "fr")).toBe("Bac");
    expect(gradeName("4s", "en")).toBe("Bac");
  });

  it("names the base-cycle grades 7ème, 8ème, 9ème", () => {
    expect(["7b", "8b", "9b"].map((code) => gradeName(code, "fr"))).toEqual(["7ème année", "8ème année", "9ème année"]);
    expect(["7b", "8b", "9b"].map((code) => gradeName(code, "en"))).toEqual(["7th grade", "8th grade", "9th grade"]);
  });

  it("never uses the American labels, in either language", () => {
    const all = Object.values(GRADE_NAMES).flatMap((names) => [names.fr, names.en]).join(" ");
    expect(all).not.toMatch(/freshman|sophomore|junior|senior/i);
  });

  it("covers every grade code of the seed taxonomy", () => {
    expect(Object.keys(GRADE_NAMES).sort()).toEqual(["1s", "2s", "3s", "4s", "7b", "8b", "9b"]);
  });

  it("falls back to the database name for a grade added later", () => {
    expect(gradeName("5x", "fr", { name_fr: "5ème année", name_en: "5th year" })).toBe("5ème année");
    expect(gradeName("5x", "en", { name_fr: "5ème année", name_en: "5th year" })).toBe("5th year");
    expect(gradeName("5x", "fr", null)).toBe("5x");
    expect(gradeName(null, "fr", null)).toBe("");
  });
});
