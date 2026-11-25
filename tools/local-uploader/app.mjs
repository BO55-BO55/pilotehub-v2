// Page script of the local uploader (served by tools/local-uploader/server.mjs).
import { BUCKET, MAX_BYTES, SHARED_SECTION, libraryPath, storageFileName, titleFromFileName, uploadScope } from "/naming.mjs";

const $ = (id) => document.getElementById(id);
const els = {
  form: $("upload-form"),
  file: $("file"),
  drop: $("drop"),
  fileName: $("file-name"),
  fileMeta: $("file-meta"),
  level: $("level"),
  grade: $("grade"),
  section: $("section"),
  sectionField: $("section-field"),
  subject: $("subject"),
  category: $("category"),
  type: $("type"),
  term: $("term"),
  termField: $("term-field"),
  termNote: $("term-note"),
  title: $("doc-title"),
  titleHint: $("title-hint"),
  replace: $("replace"),
  preview: $("path-preview"),
  submit: $("submit"),
  result: $("result"),
};
const token = document.querySelector('meta[name="uploader-token"]').content;

let options = { levels: [], categories: [], terms: [], termRequiredTypes: [], canUpload: false };

function setOptions(select, items, placeholder, { keep = false } = {}) {
  const previous = select.value;
  select.replaceChildren(new Option(placeholder, ""), ...items.map((item) => new Option(item.name, item.value)));
  select.disabled = items.length === 0;
  if (keep && items.some((item) => item.value === previous)) select.value = previous;
}

const currentLevel = () => options.levels.find((l) => l.code === els.level.value);
const currentGrade = () => currentLevel()?.grades.find((g) => g.slug === els.grade.value);
const currentCategory = () => options.categories.find((c) => c.code === els.category.value);

function onLevel() {
  const level = currentLevel();
  setOptions(els.grade, (level?.grades ?? []).map((g) => ({ value: g.slug, name: g.name })), level ? "Choose a grade" : "Choose a level first");
  onGrade();
}

function onGrade() {
  const grade = currentGrade();
  // The section choice exists only where the grade has sections (the taxonomy's `grade_sections`).
  // "All sections" is offered only when some subject is shared by all of them.
  const sections = grade?.sections ?? [];
  const hasShared = (grade?.subjects.length ?? 0) > 0;
  els.sectionField.hidden = sections.length === 0;
  els.section.required = sections.length > 0;
  setOptions(
    els.section,
    sections.length
      ? [...(hasShared ? [{ value: SHARED_SECTION, name: "All sections (shared material)" }] : []), ...sections.map((s) => ({ value: s.code, name: s.name }))]
      : [],
    "Choose a section",
  );
  els.section.value = "";
  onSection();
}

/** The subjects of the grade for the chosen section (the same rule as the library trigger). */
function onSection() {
  const grade = currentGrade();
  const scope = grade ? uploadScope(grade, els.section.value) : null;
  const subjects = scope?.ok ? scope.subjects : [];
  let placeholder = "Choose a grade first";
  if (grade && scope?.ok) placeholder = subjects.length ? "Choose a subject" : "No subjects here";
  if (grade && scope && !scope.ok) placeholder = "Choose a section first";
  setOptions(els.subject, subjects.map((s) => ({ value: s.slug, name: s.name })), placeholder, { keep: true });
  onSubject();
}

function onSubject() {
  const ready = Boolean(els.subject.value);
  setOptions(
    els.category,
    ready ? options.categories.map((c) => ({ value: c.code, name: c.name })) : [],
    ready ? "Choose a category" : "Choose a subject first",
    { keep: true },
  );
  onCategory();
}

function onCategory() {
  const category = currentCategory();
  setOptions(els.type, (category?.types ?? []).map((t) => ({ value: t.code, name: t.name })), "Default for the category", { keep: true });
  // Only exams are organised by trimester.
  const isExams = category?.code === "exams";
  els.termField.hidden = !isExams;
  setOptions(els.term, isExams ? options.terms.map((t) => ({ value: t.value, name: t.name })) : [], "Choose a trimester", { keep: true });
  update();
}

/** The section code to put in the path: none for a grade without sections or for shared material. */
function sectionCode() {
  const scope = currentGrade() ? uploadScope(currentGrade(), els.section.value) : null;
  return scope?.ok ? scope.section : null;
}

/** The document type that will apply: the chosen one, else the category's first (the trigger's default). */
function effectiveTypeCode() {
  return els.type.value || currentCategory()?.types[0]?.code || "";
}

/** Contrôle and synthèse exams belong to one trimester; national exams and corrections need not. */
function termIsRequired() {
  return currentCategory()?.code === "exams" && options.termRequiredTypes.includes(effectiveTypeCode());
}

function formatSize(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function fileProblem(file) {
  if (!file) return "";
  if (!/\.pdf$/i.test(file.name)) return "Only PDF files can be uploaded.";
  if (file.size > MAX_BYTES) return "This PDF is larger than 20 MB, the library's limit.";
  return "";
}

function update() {
  const file = els.file.files[0];
  const problem = fileProblem(file);
  els.fileName.textContent = file ? file.name : "Choose a PDF or drop it here";
  els.fileMeta.textContent = file ? problem || `${formatSize(file.size)} · PDF` : "PDF only, 20 MB max";
  els.fileMeta.style.color = problem ? "var(--danger-600)" : "";
  els.titleHint.textContent = file
    ? `Leave blank to use “${titleFromFileName(file.name)}”.`
    : "Leave blank to use the file name.";

  const folder = els.type.value || els.category.value;
  const needsTerm = termIsRequired();
  els.termNote.textContent = needsTerm ? "(required)" : "(optional)";
  els.term.required = needsTerm;
  const complete = file && !problem && els.grade.value && els.subject.value && folder && (!needsTerm || els.term.value);
  els.preview.textContent = complete
    ? `${BUCKET}/${libraryPath({ grade: els.grade.value, section: sectionCode(), subject: els.subject.value, folder, fileName: storageFileName(file.name) })}`
    : "—";
  els.submit.disabled = !complete || !options.canUpload;
}

function card(kind, heading, body, rows = [], links = []) {
  const box = document.createElement("div");
  box.className = `card ${kind}`;
  box.tabIndex = -1;
  const h = document.createElement("h2");
  h.textContent = heading;
  box.append(h);
  if (body) {
    const p = document.createElement("p");
    p.textContent = body;
    box.append(p);
  }
  if (rows.length) {
    const dl = document.createElement("dl");
    for (const [term, value] of rows) {
      const div = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = term;
      dd.textContent = value;
      div.append(dt, dd);
      dl.append(div);
    }
    box.append(dl);
  }
  if (links.length) {
    const nav = document.createElement("div");
    nav.className = "links";
    for (const [label, href] of links) {
      const a = document.createElement("a");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = label;
      nav.append(a);
    }
    box.append(nav);
  }
  return box;
}

function show(box) {
  els.result.replaceChildren(box);
  box.focus();
}

async function upload(event) {
  event.preventDefault();
  update();
  if (els.submit.disabled) return;
  const data = new FormData(els.form);
  els.submit.disabled = true;
  els.submit.setAttribute("aria-busy", "true");
  els.submit.replaceChildren(Object.assign(document.createElement("span"), { className: "spinner" }), "Uploading…");
  try {
    const response = await fetch("/api/upload", { method: "POST", body: data, headers: { "X-Uploader-Token": token } });
    const body = await response.json().catch(() => ({ error: `Unexpected response (${response.status}).` }));
    if (!response.ok) {
      show(card("error", "Upload failed", body.error ?? `Error ${response.status}`, body.path ? [["Storage path", body.path]] : []));
      return;
    }
    const visible = body.visibleInCatalogue && body.fileAccess === "full";
    show(
      card(
        "success",
        body.replaced ? "Replaced and published" : "Uploaded and published",
        visible
          ? "Students can see and open it. The website shows it within about a minute."
          : `Stored, but students cannot open it yet (catalogue: ${body.visibleInCatalogue ? "listed" : "not listed"}, file access: ${body.fileAccess}).`,
        [
          ["Title", body.title],
          ["Course", body.place],
          ["Storage path", body.path],
          ["Status", body.status],
          ...(body.term ? [["Trimester", body.term]] : []),
          ["Visible in the student catalogue", visible ? "Yes" : "No"],
        ],
        [
          ["Open course page", body.coursePage],
          ["Open document page", body.documentPage],
        ],
      ),
    );
    els.file.value = "";
    els.title.value = "";
    els.term.value = "";
    els.replace.checked = false;
  } catch {
    show(card("error", "Upload failed", "The uploader did not answer. Is it still running in the terminal?"));
  } finally {
    els.submit.removeAttribute("aria-busy");
    els.submit.replaceChildren("Upload PDF");
    update();
  }
}

async function init() {
  try {
    const response = await fetch("/api/options");
    if (!response.ok) throw new Error(String(response.status));
    options = await response.json();
  } catch {
    show(card("error", "Could not load the catalogue", "Check the uploader's terminal and the Supabase values in .env.local."));
    setOptions(els.level, [], "Unavailable");
    return;
  }
  setOptions(els.level, options.levels.map((l) => ({ value: l.code, name: l.name })), "Choose a level");
  if (!options.canUpload) {
    // Shown above the form so it is seen first on phones; not focused (nothing happened yet).
    const notice = $("notice");
    notice.replaceChildren(
      card(
        "warning",
        "Uploads are disabled",
        "Add SUPABASE_SECRET_KEY to .env.local (Supabase → Project Settings → API keys → secret key) and restart the uploader.",
      ),
    );
    notice.hidden = false;
  }
  onLevel();
}

els.level.addEventListener("change", onLevel);
els.grade.addEventListener("change", onGrade);
els.section.addEventListener("change", onSection);
els.subject.addEventListener("change", onSubject);
els.category.addEventListener("change", onCategory);
els.type.addEventListener("change", update);
els.term.addEventListener("change", update);
els.file.addEventListener("change", update);
els.form.addEventListener("submit", upload);
for (const name of ["dragenter", "dragover"]) els.drop.addEventListener(name, () => els.drop.classList.add("dragging"));
for (const name of ["dragleave", "drop"]) els.drop.addEventListener(name, () => els.drop.classList.remove("dragging"));

init();
