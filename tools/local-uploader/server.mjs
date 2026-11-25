#!/usr/bin/env node
// PiloteHub+ local PDF uploader — a personal content tool that runs ONLY on this computer.
//
//   npm run uploader      →  http://127.0.0.1:4310
//
// It is not part of the Next.js site: nothing here is built or served by Vercel
// (and .vercelignore keeps the folder out of deployments).
//
// Security boundary
//  * Refuses to start in production or on Vercel; listens on 127.0.0.1 only.
//  * Rejects requests whose Host is not 127.0.0.1/localhost (DNS rebinding) and uploads whose
//    Origin is not this page or that lack the per-run token embedded in the page (CSRF).
//  * The Supabase secret key is read from the untracked .env.local, used only here on the
//    server for the Storage upload and the optional title update, and never sent to the page
//    or printed. Taxonomy and visibility checks use the publishable key, like a visitor.
//  * Uploads follow the library convention of migration 20261121000100_open_catalogue.sql;
//    its Storage trigger publishes the document. No upload policy is added for visitors.
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { gradeName } from "../../src/lib/catalogue/taxonomy-names.mjs";
import {
  BUCKET,
  EXAMS_CATEGORY,
  MAX_BYTES,
  TERM_NAMES,
  TERM_REQUIRED_TYPES,
  coursePagePath,
  libraryPath,
  uploadScope,
  parseTerm,
  storageFileName,
  termRequired,
  titleFromFileName,
} from "./naming.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");

const envFile = join(root, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

if (process.env.NODE_ENV === "production" || process.env.VERCEL || process.env.VERCEL_ENV) {
  console.error("✗ The local uploader does not run in production or on Vercel.");
  process.exit(1);
}

const HOST = "127.0.0.1";
const PORT = Number.parseInt(process.env.UPLOADER_PORT ?? "4310", 10);
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const siteUrl = (process.env.UPLOADER_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
  /\/+$/,
  "",
);

if (!supabaseUrl || !publishableKey) {
  console.error("✗ NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set in .env.local.");
  process.exit(1);
}

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
/** Reads exactly what a visitor can see (RLS as `anon`). */
const publicDb = createClient(supabaseUrl, publishableKey, clientOptions);
/** Bypasses RLS: used only for the upload and the title of the uploaded document. */
const adminDb = secretKey.length >= 20 ? createClient(supabaseUrl, secretKey, clientOptions) : null;

const pageToken = randomBytes(24).toString("hex");
const allowedHosts = new Set([`${HOST}:${PORT}`, `localhost:${PORT}`]);
const allowedOrigins = new Set([`http://${HOST}:${PORT}`, `http://localhost:${PORT}`]);

const STATIC = {
  "/naming.mjs": { file: join(here, "naming.mjs"), type: "text/javascript; charset=utf-8" },
  "/app.mjs": { file: join(here, "app.mjs"), type: "text/javascript; charset=utf-8" },
  "/fonts/dm-sans-latin.woff2": { file: join(root, "src/app/fonts/dm-sans-latin-wght-normal.woff2"), type: "font/woff2" },
  "/fonts/dm-sans-latin-ext.woff2": { file: join(root, "src/app/fonts/dm-sans-latin-ext-wght-normal.woff2"), type: "font/woff2" },
};

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; " +
    "connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
  "X-Frame-Options": "DENY",
};

function send(res, status, type, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, "Content-Type": type });
  res.end(body);
}

function json(res, status, value) {
  send(res, status, "application/json; charset=utf-8", JSON.stringify(value));
}

function escapeAttr(value) {
  return String(value).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);
}

function validToken(header) {
  const given = Buffer.from(String(header ?? ""));
  const expected = Buffer.from(pageToken);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * School levels → grades → subjects (from `curriculum`), and categories → document types.
 * Names are the French ones students see on the site (grades use the Tunisian names: 1ère année,
 * 2ème année, 3ème année, Bac), so what you pick here is what they read.
 */
async function loadOptions() {
  const [cycles, grades, curriculum, gradeSections, categories, types] = await Promise.all([
    publicDb.from("cycles").select("id, code, name_fr, name_en").order("sort_order"),
    publicDb.from("grades").select("id, cycle_id, slug, code, name_fr, name_en").order("sort_order"),
    publicDb
      .from("curriculum")
      .select("grade_id, sort_order, subject:subjects(id, slug, name_fr), section:sections(code, name_fr, sort_order)")
      .order("sort_order"),
    publicDb.from("grade_sections").select("grade_id, section:sections(code, name_fr, sort_order)"),
    publicDb.from("categories").select("id, code, name_fr").order("sort_order"),
    publicDb.from("document_types").select("code, name_fr, category_id").order("sort_order"),
  ]);
  for (const [label, result] of Object.entries({ cycles, grades, curriculum, gradeSections, categories, types })) {
    if (result.error) throw new Error(`Could not read ${label}: ${result.error.message}`);
  }
  // From the real taxonomy and curriculum. A grade's sections are the ones `grade_sections` gives it
  // (listed even while a section has no subjects yet); rows without a section are shared by all
  // sections (or are the whole curriculum of a grade that has none); rows with a section are that
  // section's own subjects.
  const subjectsByGrade = new Map();
  const sectionsByGrade = new Map();
  for (const row of gradeSections.data) {
    const section = Array.isArray(row.section) ? row.section[0] : row.section;
    if (!section) continue;
    const sections = sectionsByGrade.get(row.grade_id) ?? new Map();
    if (!sections.has(section.code)) {
      sections.set(section.code, { code: section.code, name: section.name_fr, order: section.sort_order, subjects: [] });
    }
    sectionsByGrade.set(row.grade_id, sections);
  }
  for (const row of curriculum.data) {
    const subject = Array.isArray(row.subject) ? row.subject[0] : row.subject;
    if (!subject) continue;
    const section = Array.isArray(row.section) ? row.section[0] : row.section;
    const entry = { slug: subject.slug, name: subject.name_fr };
    if (!section) {
      const list = subjectsByGrade.get(row.grade_id) ?? [];
      if (!list.some((s) => s.slug === entry.slug)) list.push(entry);
      subjectsByGrade.set(row.grade_id, list);
      continue;
    }
    const sections = sectionsByGrade.get(row.grade_id) ?? new Map();
    const known = sections.get(section.code) ?? { code: section.code, name: section.name_fr, order: section.sort_order, subjects: [] };
    if (!known.subjects.some((s) => s.slug === entry.slug)) known.subjects.push(entry);
    sections.set(section.code, known);
    sectionsByGrade.set(row.grade_id, sections);
  }
  return {
    levels: cycles.data.map((cycle) => ({
      code: cycle.code,
      name: cycle.name_fr,
      grades: grades.data
        .filter((grade) => grade.cycle_id === cycle.id)
        .map((grade) => ({
          slug: grade.slug,
          name: gradeName(grade.code, "fr", grade),
          subjects: subjectsByGrade.get(grade.id) ?? [],
          sections: [...(sectionsByGrade.get(grade.id)?.values() ?? [])]
            .sort((a, b) => a.order - b.order)
            .map(({ code, name, subjects }) => ({ code, name, subjects })),
        })),
    })),
    categories: categories.data.map((category) => ({
      code: category.code,
      name: category.name_fr,
      types: types.data.filter((t) => t.category_id === category.id).map((t) => ({ code: t.code, name: t.name_fr })),
    })),
    terms: Object.entries(TERM_NAMES).map(([value, name]) => ({ value, name })),
    termRequiredTypes: TERM_REQUIRED_TYPES,
  };
}

function field(form, name) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

class UploadError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

async function handleUpload(req, res) {
  if (!adminDb) {
    throw new UploadError(
      503,
      "Uploading needs SUPABASE_SECRET_KEY in .env.local (Supabase → Project Settings → API keys → secret key). Add it and restart the uploader.",
    );
  }
  const length = Number.parseInt(req.headers["content-length"] ?? "0", 10);
  if (!length) throw new UploadError(411, "The upload is empty.");
  if (length > MAX_BYTES + 512 * 1024) throw new UploadError(413, "The PDF is larger than 20 MB, the library's limit.");

  const request = new Request(`http://${HOST}:${PORT}/api/upload`, {
    method: "POST",
    headers: { "content-type": req.headers["content-type"] ?? "" },
    body: Readable.toWeb(req),
    duplex: "half",
  });
  const form = await request.formData();

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new UploadError(400, "Choose a PDF file.");
  if (!/\.pdf$/i.test(file.name)) throw new UploadError(400, "Only PDF files can be uploaded here.");
  if (file.size > MAX_BYTES) throw new UploadError(413, "The PDF is larger than 20 MB, the library's limit.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
    throw new UploadError(400, "This file is not a valid PDF (it does not start with %PDF-).");
  }

  // Only combinations that exist in the catalogue structure are accepted.
  const options = await loadOptions();
  const level = options.levels.find((l) => l.code === field(form, "level"));
  const grade = level?.grades.find((g) => g.slug === field(form, "grade"));
  if (!level || !grade) throw new UploadError(400, "Choose a school level and a grade.");
  // In a grade with sections the material belongs to one section, or is shared by all of them; the
  // subjects allowed follow from that (the same rule the library trigger applies).
  const scope = uploadScope(grade, field(form, "section"));
  if (!scope.ok) {
    throw new UploadError(
      400,
      scope.reason === "choose_section"
        ? "This grade has sections: choose the section this file is for, or “All sections” for material they share."
        : "That section does not exist in this grade.",
    );
  }
  const sectionName = scope.section ? grade.sections.find((s) => s.code === scope.section)?.name : null;
  const subject = scope.subjects.find((s) => s.slug === field(form, "subject"));
  const category = options.categories.find((c) => c.code === field(form, "category"));
  const typeCode = field(form, "type");
  const type = typeCode ? category?.types.find((t) => t.code === typeCode) : null;
  if (!subject) throw new UploadError(400, "Choose a subject taught in that grade (and section).");
  if (!category) throw new UploadError(400, "Choose a category.");
  if (typeCode && !type) throw new UploadError(400, "That document type does not belong to the category.");

  const title = field(form, "title") || titleFromFileName(file.name);
  if (title.length < 2 || title.length > 200) throw new UploadError(400, "The title must be 2 to 200 characters.");

  // Trimester (exams only). The type that will apply is the one chosen, else the category's first
  // type: the same default the library trigger uses for a category folder.
  const termValue = field(form, "term");
  const term = parseTerm(termValue);
  const effectiveType = type ?? category.types[0] ?? null;
  if (termValue && term === null) throw new UploadError(400, "Choose a trimester from the list.");
  if (term !== null && category.code !== EXAMS_CATEGORY) throw new UploadError(400, "A trimester applies to exams only.");
  if (termRequired(category.code, effectiveType?.code) && term === null) {
    throw new UploadError(400, "Choose the trimester of this exam: contrôle and synthèse exams each belong to one.");
  }

  const path = libraryPath({
    grade: grade.slug,
    section: scope.section,
    subject: subject.slug,
    folder: type ? type.code : category.code,
    fileName: storageFileName(file.name),
  });
  const replace = field(form, "replace") === "on";

  const uploaded = await adminDb.storage.from(BUCKET).upload(path, bytes, {
    contentType: "application/pdf",
    upsert: replace,
  });
  if (uploaded.error) {
    const message = uploaded.error.message ?? "";
    if (/exist|duplicate/i.test(message)) {
      throw new UploadError(409, "A file with this name is already in that folder. Tick “Replace” to overwrite it, or rename the file.", {
        path: `${BUCKET}/${path}`,
      });
    }
    throw new UploadError(502, `Supabase Storage refused the upload: ${message}`);
  }

  // The library trigger registers the document in the same transaction as the upload.
  const registered = await adminDb
    .from("document_files")
    .select("document_id")
    .eq("bucket", BUCKET)
    .eq("object_path", path)
    .maybeSingle();
  if (registered.error) throw new UploadError(502, `Uploaded, but the document could not be read: ${registered.error.message}`);
  if (!registered.data) {
    const log = await adminDb
      .from("audit_log")
      .select("action, metadata")
      .eq("target_id", path)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const reason = log.data?.metadata?.reason ?? log.data?.metadata?.error ?? "no library record was created";
    throw new UploadError(422, `The file was stored but not published (${reason}). Check that the migration is applied.`, {
      path: `${BUCKET}/${path}`,
    });
  }
  const documentId = registered.data.document_id;

  // The trigger creates the document from the path alone; the display title and the trimester are
  // set in one update right after (a few milliseconds in which the exam has no trimester yet).
  const current = await adminDb.from("documents").select("title, status, term").eq("id", documentId).single();
  if (current.error) throw new UploadError(502, `Uploaded, but the document could not be read: ${current.error.message}`);
  let finalTitle = current.data.title;
  let finalTerm = current.data.term;
  const patch = {};
  if (title !== current.data.title) patch.title = title;
  if (term !== null && term !== current.data.term) patch.term = term;
  if (Object.keys(patch).length > 0) {
    const updated = await adminDb.from("documents").update(patch).eq("id", documentId).select("title, term").single();
    if (updated.error) {
      throw new UploadError(502, `Uploaded, but the title or trimester could not be set: ${updated.error.message}`, {
        path: `${BUCKET}/${path}`,
      });
    }
    finalTitle = updated.data.title;
    finalTerm = updated.data.term;
  }

  // What a student sees: the row through RLS, and whether the file can be opened.
  const [asVisitor, access] = await Promise.all([
    publicDb.from("documents").select("id").eq("id", documentId).maybeSingle(),
    publicDb.rpc("document_access", { p_document_id: documentId }),
  ]);

  console.log(`✓ uploaded ${BUCKET}/${path} → document ${documentId}`);
  return json(res, 200, {
    path: `${BUCKET}/${path}`,
    documentId,
    title: finalTitle,
    status: current.data.status,
    term: finalTerm ? (TERM_NAMES[finalTerm] ?? String(finalTerm)) : null,
    replaced: replace,
    visibleInCatalogue: Boolean(asVisitor.data),
    fileAccess: access.data ?? "unknown",
    coursePage: `${siteUrl}${coursePagePath(grade.slug, subject.slug, category.code, "fr", scope.section)}`,
    documentPage: `${siteUrl}/fr/documents/${documentId}`,
    place: [level.name, grade.name, sectionName ?? (grade.sections.length > 0 ? "all sections" : null), subject.name, `${category.name}${type ? ` (${type.name})` : ""}`]
      .filter(Boolean)
      .join(" › "),
  });
}

const page = readFileSync(join(here, "index.html"), "utf8");

const server = createServer(async (req, res) => {
  try {
    if (!allowedHosts.has(req.headers.host ?? "")) return send(res, 403, "text/plain; charset=utf-8", "Forbidden");
    const { pathname } = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);

    if (req.method === "GET" && pathname === "/") {
      return send(
        res,
        200,
        "text/html; charset=utf-8",
        page.replace("__UPLOADER_TOKEN__", escapeAttr(pageToken)).replace("__SITE_URL__", escapeAttr(siteUrl)),
      );
    }
    if (req.method === "GET" && STATIC[pathname]) {
      return send(res, 200, STATIC[pathname].type, readFileSync(STATIC[pathname].file));
    }
    if (req.method === "GET" && pathname === "/api/options") {
      return json(res, 200, { ...(await loadOptions()), canUpload: Boolean(adminDb), siteUrl });
    }
    if (req.method === "POST" && pathname === "/api/upload") {
      if (!allowedOrigins.has(req.headers.origin ?? "") || !validToken(req.headers["x-uploader-token"])) {
        return json(res, 403, { error: "This upload did not come from the uploader page. Reload it and try again." });
      }
      return await handleUpload(req, res);
    }
    return send(res, 404, "text/plain; charset=utf-8", "Not found");
  } catch (error) {
    if (error instanceof UploadError) return json(res, error.status, { error: error.message, ...error.extra });
    console.error(`✗ ${req.method} ${req.url}: ${error instanceof Error ? error.message : error}`);
    return json(res, 500, { error: "Something went wrong. Check the uploader's terminal for details." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`PiloteHub+ local uploader → http://${HOST}:${PORT}`);
  console.log(`Supabase project: ${new URL(supabaseUrl).host}`);
  console.log(adminDb ? "Uploads enabled (secret key loaded from .env.local)." : "Uploads disabled: SUPABASE_SECRET_KEY is not set in .env.local.");
  console.log("Press Ctrl+C to stop.");
});
