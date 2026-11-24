import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dictionaryFor } from "@/i18n/dictionary";
import {
  categoryLabel,
  documentMeta,
  examTypeLabel,
  formatLabel,
  gradeRange,
  openActionLabel,
  openHint,
  termLabel,
} from "@/lib/catalogue/labels";
import { isCategoryCode } from "@/lib/catalogue/types";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

const fr = dictionaryFor("fr");
const en = dictionaryFor("en");

describe("catalogue labels", () => {
  it("recognises the three designed categories only", () => {
    expect(["courses", "exercises", "exams"].every(isCategoryCode)).toBe(true);
    expect(isCategoryCode("videos")).toBe(false);
    expect(isCategoryCode(undefined)).toBe(false);
  });

  it("builds the meta line: course types name the category, exams name their type and trimester", () => {
    const base = { gradeName: "9ème année", subjectName: "Mathématiques", typeName: "Cours", term: null };
    expect(documentMeta(fr, { ...base, categoryCode: "courses" })).toBe("9ème année · Mathématiques · Cours");
    expect(documentMeta(fr, { ...base, categoryCode: "exams", typeName: "Devoir de contrôle", term: 2 })).toBe(
      "9ème année · Mathématiques · Devoir de contrôle · 2ème trimestre",
    );
    expect(documentMeta(en, { ...base, gradeName: "9th grade", subjectName: "Math", categoryCode: "exams", typeName: "Progress test", term: 1 })).toBe(
      "9th grade · Math · Progress test · 1st term",
    );
    expect(categoryLabel(fr, "videos", "Vidéo")).toBe("Vidéo");
  });

  it("labels trimesters and exam types in both languages", () => {
    expect(termLabel(fr, 1)).toBe("1er trimestre");
    expect(termLabel(fr, 3)).toBe("3ème trimestre");
    expect(termLabel(en, 2)).toBe("2nd term");
    expect(termLabel(fr, null)).toBeNull();
    expect(termLabel(fr, 4)).toBeNull();
    expect(examTypeLabel(fr, "devoir_controle")).toBe("Contrôle");
    expect(examTypeLabel(fr, "devoir_synthese")).toBe("Synthèse");
    expect(examTypeLabel(en, "devoir_controle")).toBe("Progress test");
    // A type an administrator adds later falls back to its database name.
    expect(examTypeLabel(fr, "oral", "Oral")).toBe("Oral");
  });

  it("labels formats and the main action", () => {
    expect(formatLabel(fr, "pdf")).toBe("PDF");
    expect(formatLabel(fr, "docx")).toBe("DOCX");
    expect(formatLabel(fr, "link")).toBe("Lien");
    expect(formatLabel(en, "link")).toBe("Link");
    expect(formatLabel(fr, null)).toBe("Fichier");
    expect(openActionLabel(fr, "pdf")).toBe("Télécharger le PDF");
    expect(openActionLabel(en, "pptx")).toBe("Download PPTX");
    expect(openActionLabel(en, "link")).toBe("Open link");
    expect(openHint(fr, "pdf")).toMatch(/Lis-le ici/);
    expect(openHint(en, "pdf")).toMatch(/Read it here/);
  });

  it("derives level ranges from the grades", () => {
    expect(gradeRange([])).toBe("");
    expect(
      gradeRange([
        { slug: "7th-grade", code: "7b", name: "7ème année", subjectCount: 12, sectionCount: 0 },
        { slug: "9th-grade", code: "9b", name: "9ème année", subjectCount: 12, sectionCount: 0 },
      ]),
    ).toBe("7ème année – 9ème année");
    expect(
      gradeRange([
        { slug: "freshman", code: "1s", name: "1ère année", subjectCount: 12, sectionCount: 0 },
        { slug: "baccalaureate", code: "4s", name: "Bac", subjectCount: 12, sectionCount: 0 },
      ]),
    ).toBe("1ère année – Bac");
  });
});

type Result = { data: unknown; error: { message: string } | null };

/** Minimal stand-in for the supabase-js query builder: every chain resolves to `result`. */
function fakeQuery(result: Result) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order", "limit", "maybeSingle"]) builder[method] = () => builder;
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

describe("catalogue data access", () => {
  const original = { ...process.env };
  let tables: Record<string, Result>;
  let rpc: Record<string, Result>;
  let signed: { data: { signedUrl: string } | null; error: { message: string } | null };
  let signCalls: Array<{ path: string; options: unknown }>;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefgh.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0123456789abcdef";
    tables = {};
    rpc = {};
    signCalls = [];
    signed = { data: { signedUrl: "https://abcdefgh.supabase.co/storage/v1/object/sign/x?token=t" }, error: null };
    vi.doMock("@/lib/supabase/public", () => ({
      createSupabasePublicClient: () => ({
        from: (table: string) => fakeQuery(tables[table] ?? { data: [], error: null }),
        rpc: (name: string) => Promise.resolve(rpc[name] ?? { data: null, error: null }),
        storage: {
          from: () => ({
            createSignedUrl: (path: string, _expires: number, options?: unknown) => {
              signCalls.push({ path, options });
              return Promise.resolve(signed);
            },
          }),
        },
      }),
    }));
  });

  afterEach(() => {
    process.env = { ...original };
    vi.resetModules();
    vi.unstubAllGlobals();
    vi.doUnmock("@/lib/supabase/public");
  });

  const cycles = {
    data: [
      { id: 1, code: "base", name_fr: "Enseignement de base", name_en: "Middle School" },
      { id: 2, code: "secondaire", name_fr: "Enseignement secondaire", name_en: "High School" },
    ],
    error: null,
  };
  const grades = {
    data: [
      { id: 10, cycle_id: 1, slug: "9th-grade", code: "9b", name_fr: "9ème année de base", name_en: "9th Grade" },
      { id: 20, cycle_id: 2, slug: "freshman", code: "1s", name_fr: "1ère année secondaire", name_en: "Freshman" },
      { id: 21, cycle_id: 2, slug: "baccalaureate", code: "4s", name_fr: "4ème année secondaire (Bac)", name_en: "Baccalaureate" },
    ],
    error: null,
  };

  it("groups grades by level, in the requested language, with Tunisian grade names and distinct subject counts", async () => {
    tables.cycles = cycles;
    tables.grades = grades;
    tables.curriculum = {
      data: [
        { grade_id: 10, subject_id: 1 },
        { grade_id: 10, subject_id: 2 },
        { grade_id: 10, subject_id: 2 },
      ],
      error: null,
    };
    const { getLevels } = await import("@/lib/catalogue/queries");
    const french = await getLevels("fr");
    expect(french).toEqual({
      ok: true,
      data: [
        { code: "base", name: "Enseignement de base", grades: [{ slug: "9th-grade", code: "9b", name: "9ème année", subjectCount: 2, sectionCount: 0 }] },
        {
          code: "secondaire",
          name: "Enseignement secondaire",
          grades: [
            { slug: "freshman", code: "1s", name: "1ère année", subjectCount: 0, sectionCount: 0 },
            { slug: "baccalaureate", code: "4s", name: "Bac", subjectCount: 0, sectionCount: 0 },
          ],
        },
      ],
    });
    const english = await getLevels("en");
    expect(english.ok && english.data.map((level) => level.name)).toEqual(["Middle School", "High School"]);
    expect(english.ok && english.data[1].grades.map((g) => g.name)).toEqual(["1st year", "Bac"]);
    // The English database labels are never shown to students.
    expect(JSON.stringify([french, english])).not.toMatch(/Freshman|Sophomore|Junior/);
  });

  it("reports an unreachable database as a value, not an exception", async () => {
    tables.cycles = { data: null, error: { message: "connection refused" } };
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { getLevels } = await import("@/lib/catalogue/queries");
    expect(await getLevels("fr")).toEqual({ ok: false, reason: "unavailable" });
  });

  it("reports missing configuration", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const { getFaq } = await import("@/lib/catalogue/queries");
    expect(await getFaq("fr")).toEqual({ ok: false, reason: "not_configured" });
  });

  it("treats malformed ids and slugs as not found without querying", async () => {
    const { getDocument, getCourse } = await import("@/lib/catalogue/queries");
    expect(await getDocument("fr", "not-a-uuid")).toEqual({ ok: true, data: null });
    expect(await getCourse("fr", "../etc", "math")).toEqual({ ok: true, data: null });
  });

  const examRow = (id: string, title: string, typeCode: string, term: number | null) => ({
    id,
    title,
    file_type: "pdf",
    term,
    grade: { code: "4s", name_fr: "4ème année secondaire (Bac)", name_en: "Baccalaureate" },
    subject: { name_fr: "Sciences physiques", name_en: "Physics" },
    category: { code: "exams" },
    document_type: {
      code: typeCode,
      name_fr: typeCode === "devoir_controle" ? "Devoir de contrôle" : "Devoir de synthèse",
      name_en: typeCode === "devoir_controle" ? "Progress test" : "End-of-term exam",
    },
  });

  it("returns course documents with their type and trimester, named in the requested language", async () => {
    tables.documents = { data: [examRow("d1", "DC1", "devoir_controle", 1), examRow("d2", "DS1", "devoir_synthese", null)], error: null };
    const { getCourseDocuments } = await import("@/lib/catalogue/queries");
    const result = await getCourseDocuments("fr", 21, 5);
    expect(result).toEqual({
      ok: true,
      data: [
        { id: "d1", title: "DC1", gradeName: "Bac", subjectName: "Sciences physiques", categoryCode: "exams", typeCode: "devoir_controle", typeName: "Devoir de contrôle", term: 1, fileType: "pdf", sectionCode: null, sectionName: null },
        { id: "d2", title: "DS1", gradeName: "Bac", subjectName: "Sciences physiques", categoryCode: "exams", typeCode: "devoir_synthese", typeName: "Devoir de synthèse", term: null, fileType: "pdf", sectionCode: null, sectionName: null },
      ],
    });
    const english = await getCourseDocuments("en", 21, 5);
    expect(english.ok && english.data[0]).toMatchObject({ subjectName: "Physics", typeName: "Progress test", gradeName: "Bac" });
  });

  it("search ranks with the database function, then loads each row in the right language and order", async () => {
    rpc.search_documents = { data: [{ id: "d2", title: "DS1" }, { id: "d1", title: "DC1" }, { id: "gone", title: "x" }], error: null };
    tables.documents = { data: [examRow("d1", "DC1", "devoir_controle", 2), examRow("d2", "DS1", "devoir_synthese", 3)], error: null };
    const { searchDocuments } = await import("@/lib/catalogue/queries");
    const result = await searchDocuments("fr", "physique", null);
    expect(result.ok && result.data.map((doc) => [doc.id, doc.typeName, doc.term])).toEqual([
      ["d2", "Devoir de synthèse", 3],
      ["d1", "Devoir de contrôle", 2],
    ]);
  });

  it("serves the FAQ written for the visitor's language", async () => {
    tables.faq_items = { data: [{ id: "f1", question: "Est-ce gratuit ?", answer: "Oui." }], error: null };
    const { getFaq } = await import("@/lib/catalogue/queries");
    expect(await getFaq("fr")).toEqual({ ok: true, data: [{ id: "f1", question: "Est-ce gratuit ?", answer: "Oui." }] });
  });

  describe("resolveDocumentFile (downloads and non-PDF formats)", () => {
    const id = "6f1c1f3e-7c55-4b0e-9a54-6b1f0d3c2a10";
    const stored = (extra: Record<string, unknown> = {}) => ({
      data: [{ bucket: "documents", object_path: "library/x.pdf", file_name: "DC1.pdf", file_type: "pdf", external_url: null, ...extra }],
      error: null,
    });

    it("signs stored files", async () => {
      rpc.get_document_file = stored();
      const { resolveDocumentFile } = await import("@/lib/catalogue/files");
      expect(await resolveDocumentFile(id)).toEqual({ kind: "redirect", url: signed.data?.signedUrl });
      expect(signCalls).toEqual([{ path: "library/x.pdf", options: undefined }]);
    });

    it("asks Storage for an attachment, named after the file, when downloading", async () => {
      rpc.get_document_file = stored();
      const { resolveDocumentFile } = await import("@/lib/catalogue/files");
      await resolveDocumentFile(id, { download: true });
      expect(signCalls[0].options).toEqual({ download: "DC1.pdf" });
    });

    it("follows link documents", async () => {
      rpc.get_document_file = stored({ bucket: null, object_path: null, file_type: "link", external_url: "https://example.org/v" });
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
      rpc.get_document_file = stored();
      signed = { data: null, error: { message: "Object not found" } };
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { resolveDocumentFile } = await import("@/lib/catalogue/files");
      expect(await resolveDocumentFile(id)).toEqual({ kind: "error" });
    });
  });

  describe("openStoredFile (the in-site reader's bytes)", () => {
    const id = "6f1c1f3e-7c55-4b0e-9a54-6b1f0d3c2a10";
    const stored = (extra: Record<string, unknown> = {}) => ({
      data: [{ bucket: "documents", object_path: "library/x.pdf", file_name: "DC1.pdf", file_type: "pdf", external_url: null, ...extra }],
      error: null,
    });
    const pdfBytes = () => new Response("%PDF-1.4", { status: 200, headers: { "content-length": "8", "accept-ranges": "bytes" } });

    it("streams a stored PDF, passing the browser's Range header through to Storage", async () => {
      rpc.get_document_file = stored();
      const fetchMock = vi.fn().mockResolvedValue(pdfBytes());
      vi.stubGlobal("fetch", fetchMock);
      const { openStoredFile } = await import("@/lib/catalogue/files");
      const result = await openStoredFile(id, "bytes=0-65535");
      expect(result.kind).toBe("ok");
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(signed.data?.signedUrl);
      expect(init.headers).toEqual({ Range: "bytes=0-65535" });
    });

    it("serves only PDFs: other formats and links are 'not available' here", async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const { openStoredFile } = await import("@/lib/catalogue/files");
      rpc.get_document_file = stored({ file_type: "docx" });
      expect(await openStoredFile(id, null)).toEqual({ kind: "not_available" });
      rpc.get_document_file = stored({ bucket: null, object_path: null, file_type: "link", external_url: "https://example.org" });
      expect(await openStoredFile(id, null)).toEqual({ kind: "not_available" });
      rpc.get_document_file = { data: [], error: null };
      expect(await openStoredFile(id, null)).toEqual({ kind: "not_available" });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("maps Storage answers: a missing object is 404, an outage is an error", async () => {
      rpc.get_document_file = stored();
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { openStoredFile } = await import("@/lib/catalogue/files");
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 404 })));
      expect(await openStoredFile(id, null)).toEqual({ kind: "not_available" });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
      expect(await openStoredFile(id, null)).toEqual({ kind: "error" });
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
      expect(await openStoredFile(id, null)).toEqual({ kind: "error" });
    });

    it("counts one read per opening, not one per range request", async () => {
      rpc.get_document_file = stored();
      const events: string[] = [];
      vi.doMock("@/lib/supabase/public", () => ({
        createSupabasePublicClient: () => ({
          rpc: (name: string, args: { p_event?: string }) => {
            if (name === "record_document_event") events.push(String(args.p_event));
            return Promise.resolve(name === "get_document_file" ? rpc.get_document_file : { data: null, error: null });
          },
          storage: { from: () => ({ createSignedUrl: () => Promise.resolve(signed) }) },
        }),
      }));
      vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(pdfBytes())));
      const { openStoredFile } = await import("@/lib/catalogue/files");
      await openStoredFile(id, "bytes=0-65535");
      await openStoredFile(id, "bytes=65536-131071");
      await openStoredFile(id, "bytes=131072-196607");
      expect(events).toEqual(["preview"]);
    });
  });

  describe("pdfResponseHeaders", () => {
    it("forces inline PDF display and keeps what pdf.js needs from Storage", async () => {
      const { pdfResponseHeaders } = await import("@/lib/catalogue/files");
      const upstream = new Headers({
        "content-type": "application/octet-stream",
        "content-length": "1000",
        "content-range": "bytes 0-999/5000",
        "accept-ranges": "bytes",
        etag: '"abc"',
        "set-cookie": "should=not-pass",
        "x-storage-internal": "secret",
      });
      const headers = pdfResponseHeaders(upstream, "Contrôle n°2.pdf");
      expect(headers.get("content-type")).toBe("application/pdf");
      expect(headers.get("content-disposition")).toBe('inline; filename="Contr_le n_2.pdf"');
      expect(headers.get("content-range")).toBe("bytes 0-999/5000");
      expect(headers.get("accept-ranges")).toBe("bytes");
      expect(headers.get("content-length")).toBe("1000");
      expect(headers.get("x-content-type-options")).toBe("nosniff");
      expect(headers.get("cache-control")).toBe("private, max-age=300");
      expect(headers.get("set-cookie")).toBeNull();
      expect(headers.get("x-storage-internal")).toBeNull();
    });

    it("drops Content-Length for a compressed upstream body (fetch decodes it)", async () => {
      const { pdfResponseHeaders } = await import("@/lib/catalogue/files");
      const headers = pdfResponseHeaders(new Headers({ "content-length": "100", "content-encoding": "br" }), null);
      expect(headers.get("content-length")).toBeNull();
      expect(headers.get("content-disposition")).toBe('inline; filename="document.pdf"');
    });
  });
});
