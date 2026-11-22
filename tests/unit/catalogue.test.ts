import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "@/i18n/dictionaries/en";
import {
  categoryLabel,
  coursePath,
  documentMeta,
  formatLabel,
  gradeRange,
  openActionLabel,
  openHint,
} from "@/lib/catalogue/labels";
import { isCategoryCode } from "@/lib/catalogue/types";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

describe("catalogue labels", () => {
  it("recognises the three designed categories only", () => {
    expect(["courses", "exercises", "exams"].every(isCategoryCode)).toBe(true);
    expect(isCategoryCode("videos")).toBe(false);
    expect(isCategoryCode(undefined)).toBe(false);
  });

  it("builds the Figma meta line", () => {
    expect(
      documentMeta(en, { gradeName: "9th Grade", subjectName: "Math", categoryCode: "exams", typeName: "Progress test" }),
    ).toBe("9th Grade · Math · Exam");
    expect(categoryLabel(en, "videos", "Video")).toBe("Video");
  });

  it("labels formats and the main action", () => {
    expect(formatLabel(en, "pdf")).toBe("PDF");
    expect(formatLabel(en, "docx")).toBe("DOCX");
    expect(formatLabel(en, "link")).toBe("Link");
    expect(formatLabel(en, null)).toBe("File");
    expect(openActionLabel(en, "pdf")).toBe("Download PDF");
    expect(openActionLabel(en, "pptx")).toBe("Download PPTX");
    expect(openActionLabel(en, "link")).toBe("Open link");
    expect(openHint(en, "pdf")).toMatch(/PDF in a new tab/);
  });

  it("derives level ranges and course paths", () => {
    expect(gradeRange([])).toBe("");
    expect(
      gradeRange([
        { slug: "7th-grade", name: "7th Grade", subjectCount: 12 },
        { slug: "9th-grade", name: "9th Grade", subjectCount: 12 },
      ]),
    ).toBe("7th Grade – 9th Grade");
    expect(coursePath("9th-grade", "math")).toBe("/explorer/9th-grade/math");
    expect(coursePath("9th-grade", "math", "courses")).toBe("/explorer/9th-grade/math");
    expect(coursePath("9th-grade", "math", "exams")).toBe("/explorer/9th-grade/math/exams");
  });
});

/** Minimal stand-in for the supabase-js query builder: every chain resolves to `result`. */
function fakeQuery(result: { data: unknown; error: { message: string } | null }) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order", "limit", "maybeSingle"]) builder[method] = () => builder;
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

describe("catalogue data access", () => {
  const original = { ...process.env };
  let tables: Record<string, { data: unknown; error: { message: string } | null }>;
  let rpc: Record<string, { data: unknown; error: { message: string } | null }>;
  let signed: { data: { signedUrl: string } | null; error: { message: string } | null };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefgh.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0123456789abcdef";
    tables = {};
    rpc = {};
    signed = { data: { signedUrl: "https://abcdefgh.supabase.co/storage/v1/object/sign/x" }, error: null };
    vi.doMock("@/lib/supabase/public", () => ({
      createSupabasePublicClient: () => ({
        from: (table: string) => fakeQuery(tables[table] ?? { data: [], error: null }),
        rpc: (name: string) => Promise.resolve(rpc[name] ?? { data: null, error: null }),
        storage: { from: () => ({ createSignedUrl: () => Promise.resolve(signed) }) },
      }),
    }));
  });

  afterEach(() => {
    process.env = { ...original };
    vi.resetModules();
    vi.doUnmock("@/lib/supabase/public");
  });

  it("groups grades by level and counts distinct subjects", async () => {
    tables.cycles = { data: [{ id: 1, code: "base", name_en: "Middle School" }, { id: 2, code: "secondaire", name_en: "High School" }], error: null };
    tables.grades = {
      data: [
        { id: 10, cycle_id: 1, slug: "9th-grade", name_en: "9th Grade" },
        { id: 20, cycle_id: 2, slug: "freshman", name_en: "Freshman" },
      ],
      error: null,
    };
    tables.curriculum = {
      data: [
        { grade_id: 10, subject_id: 1 },
        { grade_id: 10, subject_id: 2 },
        { grade_id: 10, subject_id: 2 },
      ],
      error: null,
    };
    const { getLevels } = await import("@/lib/catalogue/queries");
    const result = await getLevels();
    expect(result).toEqual({
      ok: true,
      data: [
        { code: "base", name: "Middle School", grades: [{ slug: "9th-grade", name: "9th Grade", subjectCount: 2 }] },
        { code: "secondaire", name: "High School", grades: [{ slug: "freshman", name: "Freshman", subjectCount: 0 }] },
      ],
    });
  });

  it("reports an unreachable database as a value, not an exception", async () => {
    tables.cycles = { data: null, error: { message: "connection refused" } };
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { getLevels } = await import("@/lib/catalogue/queries");
    expect(await getLevels()).toEqual({ ok: false, reason: "unavailable" });
  });

  it("reports missing configuration", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const { getFaq } = await import("@/lib/catalogue/queries");
    expect(await getFaq()).toEqual({ ok: false, reason: "not_configured" });
  });

  it("treats malformed ids and slugs as not found without querying", async () => {
    const { getDocument, getCourse } = await import("@/lib/catalogue/queries");
    expect(await getDocument("not-a-uuid")).toEqual({ ok: true, data: null });
    expect(await getCourse("../etc", "math")).toEqual({ ok: true, data: null });
  });

  it("maps search rows to document summaries", async () => {
    rpc.search_documents = {
      data: [
        {
          id: "d1",
          title: "Controle math 2",
          grade_slug: "9th-grade",
          grade_name: "9th Grade",
          subject_slug: "math",
          subject_name: "Math",
          category_code: "exams",
          type_name: "Progress test",
          file_type: "pdf",
          published_at: "2026-11-21T10:00:00Z",
        },
      ],
      error: null,
    };
    const { searchDocuments } = await import("@/lib/catalogue/queries");
    expect(await searchDocuments("math", null)).toEqual({
      ok: true,
      data: [
        {
          id: "d1",
          title: "Controle math 2",
          gradeName: "9th Grade",
          subjectName: "Math",
          categoryCode: "exams",
          typeName: "Progress test",
          fileType: "pdf",
        },
      ],
    });
  });

  describe("resolveDocumentFile", () => {
    const id = "6f1c1f3e-7c55-4b0e-9a54-6b1f0d3c2a10";

    it("signs stored files", async () => {
      rpc.get_document_file = { data: [{ bucket: "documents", object_path: "library/x.pdf", external_url: null }], error: null };
      const { resolveDocumentFile } = await import("@/lib/catalogue/files");
      expect(await resolveDocumentFile(id)).toEqual({ kind: "redirect", url: signed.data?.signedUrl });
    });

    it("follows link documents", async () => {
      rpc.get_document_file = { data: [{ bucket: null, object_path: null, external_url: "https://example.org/v" }], error: null };
      const { resolveDocumentFile } = await import("@/lib/catalogue/files");
      expect(await resolveDocumentFile(id)).toEqual({ kind: "redirect", url: "https://example.org/v" });
    });

    it("sends locked or unknown documents back to their page", async () => {
      rpc.get_document_file = { data: [], error: null };
      const { resolveDocumentFile } = await import("@/lib/catalogue/files");
      expect(await resolveDocumentFile(id)).toEqual({ kind: "not_available" });
      expect(await resolveDocumentFile("nope")).toEqual({ kind: "not_available" });
    });

    it("reports storage failures", async () => {
      rpc.get_document_file = { data: [{ bucket: "documents", object_path: "library/x.pdf", external_url: null }], error: null };
      signed = { data: null, error: { message: "Object not found" } };
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { resolveDocumentFile } = await import("@/lib/catalogue/files");
      expect(await resolveDocumentFile(id)).toEqual({ kind: "error" });
    });
  });
});
