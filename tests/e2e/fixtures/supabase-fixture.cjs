/**
 * A stand-in for the part of Supabase's REST API (PostgREST) that the catalogue reads, answered
 * from fixture rows inside the server process. It is loaded into `next start` with
 * `NODE_OPTIONS=--require <this file>` by the sections e2e test and by anyone who wants to look at
 * the section pages locally; nothing here is part of the website and nothing is ever written to a
 * Supabase project.
 *
 * It replaces `globalThis.fetch` for requests to `…/rest/v1/…` only; every other request goes to the
 * real fetch. It understands exactly what the catalogue uses: select lists with `alias:table(cols)`
 * embeds, `eq.` / `in.` / `is.` filters, order, limit, the single-object Accept header and the two RPCs.
 *
 * DATA: the taxonomy is a copy of the dev project's (10 sections, 14 subjects, 7 grades and the real
 * `grade_sections`), and the curriculum of 2ème, 3ème and the Bac is read from the migration
 * `supabase/migrations/20261125000100_curriculum_by_section.sql` itself, so these tests exercise the
 * rows that migration creates. Only the documents are TEST DATA: a handful of titles ending in
 * "(fixture)", never to be copied into a real database.
 */

// A CommonJS preload (`node --require`): `require` is the only way to load these here.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
/* eslint-enable @typescript-eslint/no-require-imports */

const SECTIONS = [
  { id: 1, code: "sciences", name_fr: "Sciences", name_en: "Sciences", sort_order: 1 },
  { id: 2, code: "lettres", name_fr: "Lettres", name_en: "Arts", sort_order: 2 },
  { id: 3, code: "eco_services", name_fr: "Économie et Services", name_en: "Economics & Services", sort_order: 3 },
  { id: 4, code: "tech_info", name_fr: "Technologies de l'informatique", name_en: "IT Technologies", sort_order: 4 },
  { id: 5, code: "maths", name_fr: "Mathématiques", name_en: "Mathematics", sort_order: 5 },
  { id: 6, code: "sciences_exp", name_fr: "Sciences expérimentales", name_en: "Experimental Sciences", sort_order: 6 },
  { id: 7, code: "eco_gestion", name_fr: "Économie et Gestion", name_en: "Economics & Management", sort_order: 7 },
  { id: 8, code: "sciences_tech", name_fr: "Sciences techniques", name_en: "Technical Sciences", sort_order: 8 },
  { id: 9, code: "sciences_info", name_fr: "Sciences de l'informatique", name_en: "Computer Science", sort_order: 9 },
  { id: 10, code: "sport", name_fr: "Sport", name_en: "Sport", sort_order: 10 },
];
const CYCLES = [
  { id: 1, code: "base", name_fr: "Enseignement de base", name_en: "Middle School", sort_order: 1 },
  { id: 2, code: "secondaire", name_fr: "Enseignement secondaire", name_en: "High School", sort_order: 2 },
];
const GRADES = [
  { id: 1, cycle_id: 1, slug: "7th-grade", code: "7b", name_fr: "7ème année de base", name_en: "7th Grade", sort_order: 1 },
  { id: 2, cycle_id: 1, slug: "8th-grade", code: "8b", name_fr: "8ème année de base", name_en: "8th Grade", sort_order: 2 },
  { id: 3, cycle_id: 1, slug: "9th-grade", code: "9b", name_fr: "9ème année de base", name_en: "9th Grade", sort_order: 3 },
  { id: 4, cycle_id: 2, slug: "freshman", code: "1s", name_fr: "1ère année secondaire", name_en: "Freshman", sort_order: 4 },
  { id: 5, cycle_id: 2, slug: "sophomore", code: "2s", name_fr: "2ème année secondaire", name_en: "Sophomore", sort_order: 5 },
  { id: 6, cycle_id: 2, slug: "junior", code: "3s", name_fr: "3ème année secondaire", name_en: "Junior", sort_order: 6 },
  { id: 7, cycle_id: 2, slug: "baccalaureate", code: "4s", name_fr: "4ème année secondaire (Bac)", name_en: "Baccalaureate", sort_order: 7 },
];
const SUBJECTS = [
  { id: 1, slug: "arabic", name_fr: "Arabe", name_en: "Arabic", sort_order: 1 },
  { id: 2, slug: "french", name_fr: "Français", name_en: "French", sort_order: 2 },
  { id: 3, slug: "english", name_fr: "Anglais", name_en: "English", sort_order: 3 },
  { id: 4, slug: "math", name_fr: "Mathématiques", name_en: "Math", sort_order: 4 },
  { id: 5, slug: "physics", name_fr: "Sciences physiques", name_en: "Physics", sort_order: 5 },
  { id: 6, slug: "science", name_fr: "Sciences de la vie et de la Terre", name_en: "Science", sort_order: 6 },
  { id: 7, slug: "technology", name_fr: "Technologie", name_en: "Technology", sort_order: 7 },
  { id: 8, slug: "computer-science", name_fr: "Informatique", name_en: "Computer Science", sort_order: 8 },
  { id: 9, slug: "islamic-education", name_fr: "Éducation islamique", name_en: "Islamic Education", sort_order: 9 },
  { id: 10, slug: "civic-education", name_fr: "Éducation civique", name_en: "Civic Education", sort_order: 10 },
  { id: 11, slug: "geography", name_fr: "Géographie", name_en: "Geography", sort_order: 11 },
  { id: 12, slug: "history", name_fr: "Histoire", name_en: "History", sort_order: 12 },
  { id: 13, slug: "philosophy", name_fr: "Philosophie", name_en: "Philosophy", sort_order: 13 },
  { id: 14, slug: "optional-language", name_fr: "Langue optionnelle", name_en: "Optional Language", sort_order: 14 },
];
const CATEGORIES = [
  { id: 1, code: "courses", name_fr: "Cours", name_en: "Courses", sort_order: 1 },
  { id: 2, code: "exercises", name_fr: "Exercices", name_en: "Exercises", sort_order: 2 },
  { id: 3, code: "exams", name_fr: "Examens", name_en: "Exams", sort_order: 3 },
];
const TYPES = [
  { id: 1, category_id: 1, code: "course", name_fr: "Cours", name_en: "Course", sort_order: 1 },
  { id: 5, category_id: 3, code: "devoir_controle", name_fr: "Devoir de contrôle", name_en: "Progress test", sort_order: 1 },
  { id: 6, category_id: 3, code: "devoir_synthese", name_fr: "Devoir de synthèse", name_en: "End-of-term exam", sort_order: 2 },
];

// `grade_sections` as in the dev project: which sections each grade has.
const sectionId = (code) => SECTIONS.find((section) => section.code === code).id;
const GRADE_SECTION_CODES = {
  5: ["sciences", "lettres", "eco_services", "tech_info", "sport"],
  6: ["lettres", "maths", "sciences_exp", "eco_gestion", "sciences_tech", "sciences_info", "sport"],
  7: ["lettres", "maths", "sciences_exp", "eco_gestion", "sciences_tech", "sciences_info", "sport"],
};
const GRADE_SECTIONS = Object.entries(GRADE_SECTION_CODES).flatMap(([grade, codes]) =>
  codes.map((code) => ({ grade_id: Number(grade), section_id: sectionId(code) })),
);

// Grades without tracks keep one subject list (the taxonomy seed's).
const PLAIN = ["arabic", "french", "english", "math", "physics", "science", "technology", "computer-science", "islamic-education", "civic-education", "geography", "history"];
const subjectBySlug = (slug) => SUBJECTS.find((subject) => subject.slug === slug);
const CURRICULUM = [];
for (const gradeId of [1, 2, 3, 4]) {
  for (const slug of PLAIN) {
    const subject = subjectBySlug(slug);
    CURRICULUM.push({ grade_id: gradeId, subject_id: subject.id, section_id: null, sort_order: subject.sort_order, description: null });
  }
}
// 2ème, 3ème and Bac: the rows of the curriculum-by-section migration, read from the file.
const migration = fs.readFileSync(path.join(__dirname, "../../../supabase/migrations/20261125000100_curriculum_by_section.sql"), "utf8");
for (const match of migration.matchAll(/\(\s*'([a-z-]+)',\s*'([a-z_]+)',\s*array\[([^\]]*)\]\s*\)/g)) {
  const grade = GRADES.find((candidate) => candidate.slug === match[1]);
  const section = SECTIONS.find((candidate) => candidate.code === match[2]);
  if (!grade || !section) throw new Error(`fixture: unknown grade or section in the migration: ${match[1]}/${match[2]}`);
  for (const slug of [...match[3].matchAll(/'([a-z-]+)'/g)].map((m) => m[1])) {
    const subject = subjectBySlug(slug);
    if (!subject) throw new Error(`fixture: unknown subject in the migration: ${slug}`);
    CURRICULUM.push({ grade_id: grade.id, subject_id: subject.id, section_id: section.id, sort_order: subject.sort_order, description: null });
  }
}

let nextId = 1;
const doc = (title, grade_id, subject_id, sectionCode, category_id, document_type_id, term) => ({
  id: `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`,
  title, grade_id, subject_id, section_id: sectionCode ? sectionId(sectionCode) : null, category_id, document_type_id, term,
  file_type: "pdf", sort_order: 0, published_at: "2026-11-01T00:00:00Z", status: "published",
});
const DOCUMENTS = [
  // Bac physics, filed under the section each is for: exams of every kind.
  doc("Physique ST — contrôle 1 (fixture)", 7, 5, "sciences_tech", 3, 5, 1),
  doc("Physique ST — contrôle 2 (fixture)", 7, 5, "sciences_tech", 3, 5, 2),
  doc("Physique ST — synthèse 1 (fixture)", 7, 5, "sciences_tech", 3, 6, 1),
  doc("Physique ST — cours (fixture)", 7, 5, "sciences_tech", 1, 1, null),
  doc("Physique SE — contrôle 1 (fixture)", 7, 5, "sciences_exp", 3, 5, 1),
  doc("Physique SE — contrôle 2 (fixture)", 7, 5, "sciences_exp", 3, 5, 2),
  doc("Physique M — contrôle 1 (fixture)", 7, 5, "maths", 3, 5, 1),
  // Not filed under any section: no Bac subject is shared, so no section may show it.
  doc("Physique non classée (fixture)", 7, 5, null, 3, 5, 3),
  // Bac technology (Sciences techniques only) and mathematics (one row per section).
  doc("Technologie ST — contrôle 1 (fixture)", 7, 7, "sciences_tech", 3, 5, 1),
  doc("Maths M — contrôle 1 (fixture)", 7, 4, "maths", 3, 5, 1),
  doc("Maths SE — contrôle 1 (fixture)", 7, 4, "sciences_exp", 3, 5, 1),
  doc("Maths ST — contrôle 2 (fixture)", 7, 4, "sciences_tech", 3, 5, 2),
  // A grade without sections.
  doc("Maths 9e — contrôle 1 (fixture)", 3, 4, null, 3, 5, 1),
];

const TABLES = {
  sections: SECTIONS, cycles: CYCLES, grades: GRADES, grade_sections: GRADE_SECTIONS, subjects: SUBJECTS, categories: CATEGORIES,
  document_types: TYPES, curriculum: CURRICULUM, documents: DOCUMENTS,
};
// alias used in select lists → [foreign key on the row, table]
const RELATIONS = {
  cycle: ["cycle_id", "cycles"], grade: ["grade_id", "grades"], subject: ["subject_id", "subjects"],
  section: ["section_id", "sections"], category: ["category_id", "categories"], document_type: ["document_type_id", "document_types"],
};

/** Splits "a, b:t(x, y), c" at top-level commas. */
function splitTop(text) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === "," && depth === 0) { parts.push(current.trim()); current = ""; } else current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function project(source, select) {
  if (!select || select === "*") return { ...source };
  const out = {};
  for (const item of splitTop(select)) {
    const embed = item.match(/^(?:(\w+):)?(\w+)\((.*)\)$/s);
    if (embed) {
      const alias = embed[1] ?? embed[2];
      const [fk, table] = RELATIONS[alias] ?? RELATIONS[embed[2]] ?? [];
      const target = fk ? TABLES[table].find((candidate) => candidate.id === source[fk]) : null;
      out[alias] = target ? project(target, embed[3]) : null;
    } else {
      out[item] = source[item] ?? null;
    }
  }
  return out;
}

function matches(source, key, expression) {
  const [operator, ...rest] = expression.split(".");
  const value = rest.join(".");
  const actual = source[key];
  if (operator === "eq") return String(actual) === value;
  if (operator === "in") return value.replace(/^\(|\)$/g, "").split(",").map((v) => v.replace(/^"|"$/g, "")).includes(String(actual));
  if (operator === "is") return value === "null" ? actual === null || actual === undefined : actual !== null && actual !== undefined;
  if (operator === "not") return !matches(source, key, value);
  return true;
}

function query(url, accept) {
  const table = url.pathname.replace("/rest/v1/", "");
  if (!TABLES[table]) return respond(404, { message: `unknown table ${table}` });
  let rows = TABLES[table].filter((candidate) => {
    for (const [key, expression] of url.searchParams) {
      if (["select", "order", "limit", "offset"].includes(key)) continue;
      if (!matches(candidate, key, expression)) return false;
    }
    return true;
  });
  const order = url.searchParams.get("order");
  if (order) {
    const keys = order.split(",").map((part) => part.split("."));
    rows = [...rows].sort((a, b) => {
      for (const [column, direction = "asc"] of keys) {
        const left = a[column] ?? null;
        const right = b[column] ?? null;
        if (left === right) continue;
        if (left === null) return direction === "asc" ? 1 : -1;
        if (right === null) return direction === "asc" ? -1 : 1;
        return (left < right ? -1 : 1) * (direction === "asc" ? 1 : -1);
      }
      return 0;
    });
  }
  const limit = Number(url.searchParams.get("limit"));
  if (limit) rows = rows.slice(0, limit);
  const select = url.searchParams.get("select");
  const body = rows.map((candidate) => project(candidate, select));
  if (accept.includes("vnd.pgrst.object+json")) {
    if (body.length !== 1) {
      return respond(406, { code: "PGRST116", details: `The result contains ${body.length} rows`, hint: null, message: "JSON object requested, multiple (or no) rows returned" });
    }
    return respond(200, body[0]);
  }
  return respond(200, body);
}

function rpc(name, params) {
  if (name === "document_access") return respond(200, "full");
  if (name === "search_documents") {
    const ids = DOCUMENTS.filter((d) => !params.p_category || CATEGORIES.find((c) => c.id === d.category_id)?.code === params.p_category)
      .slice(0, params.p_limit ?? 30)
      .map((d) => ({ id: d.id }));
    return respond(200, ids);
  }
  return respond(200, null);
}

function respond(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

const realFetch = globalThis.fetch;
globalThis.fetch = async function fixtureFetch(input, init) {
  const text = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(text);
  if (!url.pathname.startsWith("/rest/v1/")) return realFetch(input, init);
  const headers = new Headers(init?.headers ?? (typeof input === "object" && "headers" in input ? input.headers : undefined));
  const method = (init?.method ?? "GET").toUpperCase();
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const body = typeof init?.body === "string" ? JSON.parse(init.body || "{}") : {};
    return rpc(url.pathname.replace("/rest/v1/rpc/", ""), body);
  }
  if (method !== "GET" && method !== "HEAD") return respond(405, { message: "the fixture is read-only" });
  return query(url, headers.get("accept") ?? "");
};
