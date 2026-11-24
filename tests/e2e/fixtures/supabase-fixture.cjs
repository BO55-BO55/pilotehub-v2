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
 * DATA: the section codes and names are the real ones of the `sections` table (taxonomy). Which
 * subjects belong to which section, and the documents, are TEST DATA, deliberately small and
 * labelled "(fixture)" — they are not curriculum and must never be copied into a real database.
 */

const SECTIONS = [
  { id: 5, code: "maths", name_fr: "Mathématiques", name_en: "Mathematics", sort_order: 5 },
  { id: 6, code: "sciences_exp", name_fr: "Sciences expérimentales", name_en: "Experimental Sciences", sort_order: 6 },
  { id: 8, code: "sciences_tech", name_fr: "Sciences techniques", name_en: "Technical Sciences", sort_order: 8 },
];
const CYCLES = [
  { id: 1, code: "base", name_fr: "Enseignement de base", name_en: "Middle School", sort_order: 1 },
  { id: 2, code: "secondaire", name_fr: "Enseignement secondaire", name_en: "High School", sort_order: 2 },
];
const GRADES = [
  { id: 10, cycle_id: 1, slug: "9th-grade", code: "9b", name_fr: "9ème année de base", name_en: "9th Grade", sort_order: 3 },
  { id: 20, cycle_id: 2, slug: "freshman", code: "1s", name_fr: "1ère année secondaire", name_en: "Freshman", sort_order: 4 },
  { id: 21, cycle_id: 2, slug: "baccalaureate", code: "4s", name_fr: "4ème année secondaire (Bac)", name_en: "Baccalaureate", sort_order: 7 },
];
const SUBJECTS = [
  { id: 1, slug: "arabic", name_fr: "Arabe", name_en: "Arabic", sort_order: 1 },
  { id: 4, slug: "math", name_fr: "Mathématiques", name_en: "Math", sort_order: 4 },
  { id: 5, slug: "physics", name_fr: "Sciences physiques", name_en: "Physics", sort_order: 5 },
  { id: 7, slug: "technology", name_fr: "Technologie", name_en: "Technology", sort_order: 7 },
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

const row = (grade_id, subject_id, section_id, sort_order, description = null) => ({ grade_id, subject_id, section_id, sort_order, description });
const CURRICULUM = [
  // 9th grade and 1st year: no sections.
  row(10, 1, null, 1), row(10, 4, null, 2), row(10, 5, null, 3),
  row(20, 1, null, 1), row(20, 4, null, 2),
  // Baccalauréat: Arabic and physics are shared by all sections; the rest belong to sections.
  row(21, 1, null, 1),
  row(21, 5, null, 2, "Physique commune (fixture)"),
  row(21, 4, 5, 3), row(21, 4, 6, 3), row(21, 4, 8, 3),
  row(21, 5, 6, 4, "Physique des sciences expérimentales (fixture)"),
  row(21, 7, 8, 5),
];

let nextId = 1;
const doc = (title, grade_id, subject_id, section_id, category_id, document_type_id, term) => ({
  id: `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`,
  title, grade_id, subject_id, section_id, category_id, document_type_id, term,
  file_type: "pdf", sort_order: 0, published_at: "2026-11-01T00:00:00Z", status: "published",
});
const DOCUMENTS = [
  // Physics (shared course, plus its own row in sciences_exp): exams of every kind.
  doc("Physique SE — contrôle 1 (fixture)", 21, 5, 6, 3, 5, 1),
  doc("Physique SE — contrôle 2 (fixture)", 21, 5, 6, 3, 5, 2),
  doc("Physique ST — synthèse 1 (fixture)", 21, 5, 8, 3, 6, 1),
  doc("Physique commune — contrôle 3 (fixture)", 21, 5, null, 3, 5, 3),
  doc("Physique SE — cours (fixture)", 21, 5, 6, 1, 1, null),
  // Mathematics (one row per section, no shared row).
  doc("Maths M — contrôle 1 (fixture)", 21, 4, 5, 3, 5, 1),
  doc("Maths SE — contrôle 1 (fixture)", 21, 4, 6, 3, 5, 1),
  doc("Maths ST — contrôle 2 (fixture)", 21, 4, 8, 3, 5, 2),
  // A grade without sections.
  doc("Maths 9e — contrôle 1 (fixture)", 10, 4, null, 3, 5, 1),
];

const TABLES = {
  sections: SECTIONS, cycles: CYCLES, grades: GRADES, subjects: SUBJECTS, categories: CATEGORIES,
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
