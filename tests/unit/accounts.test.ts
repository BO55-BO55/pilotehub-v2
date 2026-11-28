import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountsGateFor, supabaseProjectRef } from "@/lib/accounts/gate";
import { fill, IDLE, type AccountFormState } from "@/lib/accounts/form-state";
import {
  onboardingState,
  safeLocalNext,
  studentHomePath,
  validateSchoolChoice,
  type SchoolGrade,
} from "@/lib/accounts/school";

/**
 * Student accounts: the configuration gate, the school-choice rules (grade, then a section of THAT
 * grade), and the Server Actions end to end against an in-memory stand-in for Supabase that applies
 * the same rules as the database: a user reads and updates only their own profile (RLS), and a section
 * must belong to the profile's grade (the profiles_check_section trigger). The real policies and
 * trigger are tested on Postgres in supabase/tests/050_student_school_choice.sql.
 */

const section = (id: number, code: string, name: string, subjectCount = 9) => ({ id, code, name, subjectCount });
// The real taxonomy's shape: ids and codes as in the dev project (supabase/migrations, grade_sections).
const GRADES: SchoolGrade[] = [
  { id: 3, slug: "9th-grade", code: "9b", name: "9ème année", levelName: "Enseignement de base", subjectCount: 12, sections: [] },
  { id: 4, slug: "freshman", code: "1s", name: "1ère année", levelName: "Enseignement secondaire", subjectCount: 12, sections: [] },
  {
    id: 5, slug: "sophomore", code: "2s", name: "2ème année", levelName: "Enseignement secondaire", subjectCount: 0,
    sections: [section(1, "sciences", "Sciences", 11), section(2, "lettres", "Lettres"), section(3, "eco_services", "Économie et services"), section(4, "tech_info", "Technologies de l'informatique", 11), section(10, "sport", "Sport", 0)],
  },
  {
    id: 7, slug: "baccalaureate", code: "4s", name: "Bac", levelName: "Enseignement secondaire", subjectCount: 0,
    sections: [section(2, "lettres", "Lettres", 8), section(5, "maths", "Mathématiques"), section(6, "sciences_exp", "Sciences expérimentales"), section(7, "eco_gestion", "Économie et gestion"), section(8, "sciences_tech", "Sciences techniques"), section(9, "sciences_info", "Sciences de l'informatique", 8), section(10, "sport", "Sport", 6)],
  },
];

describe("the accounts gate", () => {
  const url = "https://tzhafbydypuwxeaxaumg.supabase.co";
  it("is off unless STUDENT_ACCOUNTS_PROJECT_REF is set", () => {
    expect(accountsGateFor(url, undefined)).toEqual({ enabled: false, reason: "off" });
    expect(accountsGateFor(url, "  ")).toEqual({ enabled: false, reason: "off" });
  });
  it("stays off when the ref names another project (an environment still pointing to a shared database)", () => {
    expect(accountsGateFor(url, "stagingprojectref0000")).toEqual({ enabled: false, reason: "other_project" });
  });
  it("is on only for the project the site is connected to", () => {
    expect(accountsGateFor("https://stagingprojectref0000.supabase.co", "stagingprojectref0000")).toEqual({ enabled: true, projectRef: "stagingprojectref0000" });
    expect(accountsGateFor("https://stagingprojectref0000.supabase.co/", " StagingProjectRef0000 ").enabled).toBe(true);
  });
  it("is off without a usable Supabase URL", () => {
    expect(accountsGateFor(undefined, "x")).toEqual({ enabled: false, reason: "not_configured" });
    expect(accountsGateFor("not a url", "x")).toEqual({ enabled: false, reason: "not_configured" });
  });
  it("reads the ref from a Supabase URL, or the host of a local stand-in", () => {
    expect(supabaseProjectRef(url)).toBe("tzhafbydypuwxeaxaumg");
    expect(supabaseProjectRef("http://supabase.fixture.test:8000")).toBe("supabase.fixture.test");
  });
});

describe("choosing a grade and a section", () => {
  it("needs a grade, an existing one", () => {
    expect(validateSchoolChoice(GRADES, "", "")).toEqual({ ok: false, error: "grade_required" });
    expect(validateSchoolChoice(GRADES, "5th-grade", "")).toEqual({ ok: false, error: "unknown_grade" });
  });
  it("saves a grade without sections as it is, and refuses a section for it", () => {
    expect(validateSchoolChoice(GRADES, "freshman", "")).toMatchObject({ ok: true, grade: { slug: "freshman" }, section: null });
    expect(validateSchoolChoice(GRADES, "freshman", "maths")).toMatchObject({ ok: false, error: "no_sections" });
  });
  it("asks a grade with sections for one of ITS sections", () => {
    expect(validateSchoolChoice(GRADES, "baccalaureate", "")).toMatchObject({ ok: false, error: "section_required", grade: { slug: "baccalaureate" } });
    expect(validateSchoolChoice(GRADES, "baccalaureate", "sciences")).toMatchObject({ ok: false, error: "unknown_section" });
    expect(validateSchoolChoice(GRADES, "sophomore", "sciences_tech")).toMatchObject({ ok: false, error: "unknown_section" });
    expect(validateSchoolChoice(GRADES, "baccalaureate", "sciences_tech")).toMatchObject({ ok: true, section: { code: "sciences_tech", id: 8 } });
  });
});

describe("onboarding state", () => {
  it("starts with the grade", () => {
    expect(onboardingState(null, GRADES)).toEqual({ status: "needs_grade" });
    expect(onboardingState({ gradeId: null, sectionId: null }, GRADES)).toEqual({ status: "needs_grade" });
  });
  it("asks for a section only in a grade that has sections", () => {
    expect(onboardingState({ gradeId: 7, sectionId: null }, GRADES)).toMatchObject({ status: "needs_section", grade: { slug: "baccalaureate" } });
    expect(onboardingState({ gradeId: 4, sectionId: null }, GRADES)).toMatchObject({ status: "complete", grade: { slug: "freshman" }, section: null });
  });
  it("asks again when the stored choice no longer exists in the taxonomy", () => {
    expect(onboardingState({ gradeId: 99, sectionId: null }, GRADES)).toEqual({ status: "needs_grade" });
    expect(onboardingState({ gradeId: 7, sectionId: 1 }, GRADES)).toMatchObject({ status: "needs_section" });
  });
  it("opens the catalogue on the student's grade and section", () => {
    const bac = onboardingState({ gradeId: 7, sectionId: 8 }, GRADES);
    const first = onboardingState({ gradeId: 4, sectionId: null }, GRADES);
    if (bac.status !== "complete" || first.status !== "complete") throw new Error("expected complete");
    expect(studentHomePath(bac)).toBe("/explorer/baccalaureate?section=sciences_tech");
    expect(studentHomePath(first)).toBe("/explorer/freshman");
  });
});

describe("post-sign-in destinations", () => {
  it("accepts this site's pages in the same language", () => {
    expect(safeLocalNext("fr", "/fr/explorer/baccalaureate/physics/exams?section=maths&term=1")).toBe("/fr/explorer/baccalaureate/physics/exams?section=maths&term=1");
    expect(safeLocalNext("en", "/en")).toBe("/en");
  });
  it("refuses other origins, other languages and account pages", () => {
    for (const value of ["//evil.example", "https://evil.example", "/fr//evil.example", "/fr\\evil", "/en/explorer", "/fr/sign-in", "/fr/auth/confirm?x", "/frx", "/fr/\nx", 42, null]) {
      expect(safeLocalNext("fr", value), String(value)).toBeNull();
    }
  });
  it("fills placeholders in account strings", () => {
    expect(fill("{count} matières", { count: 9 })).toBe("9 matières");
    expect(fill("Lien envoyé à {email}.", { email: "a@b.tn" })).toBe("Lien envoyé à a@b.tn.");
  });
});

// The Server Actions, end to end against an in-memory Supabase ------------------------------------------

class Redirect extends Error {
  constructor(readonly url: string) {
    super(`redirect ${url}`);
  }
}

type Profile = { grade_id: number | null; section_id: number | null; status: "active" | "suspended" | "deactivated"; locale: string };

const auth = vi.hoisted(() => ({
  users: new Map<string, { id: string; email: string; password: string; confirmed: boolean }>(),
  profiles: new Map<string, { grade_id: number | null; section_id: number | null; status: "active" | "suspended" | "deactivated"; locale: string }>(),
  /** The session cookie of the browser making the current request. */
  session: null as string | null,
  /** Supabase Auth "Confirm email" setting. */
  confirmEmail: true,
  sentLinks: [] as Array<{ email: string; redirectTo: string }>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "staging.example", "x-forwarded-proto": "https" }),
}));
vi.mock("@/lib/catalogue/queries", () => ({ getSchoolOptions: async () => ({ ok: true, data: GRADES }) }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => fakeClient() }));

function fakeClient() {
  const sectionBelongs = (gradeId: number | null, sectionId: number | null) =>
    sectionId === null || GRADES.find((grade) => grade.id === gradeId)?.sections.some((s) => s.id === sectionId) === true;
  return {
    auth: {
      async signUp({ email, password, options }: { email: string; password: string; options: { emailRedirectTo: string } }) {
        let user = [...auth.users.values()].find((u) => u.email === email);
        if (!user) {
          user = { id: `user-${auth.users.size + 1}`, email, password, confirmed: !auth.confirmEmail };
          auth.users.set(user.id, user);
          auth.profiles.set(user.id, { grade_id: null, section_id: null, status: "active", locale: "en" }); // on_auth_user_created
        }
        if (auth.confirmEmail) {
          auth.sentLinks.push({ email, redirectTo: options.emailRedirectTo });
          return { data: { user: { id: user.id }, session: null }, error: null };
        }
        auth.session = user.id;
        return { data: { user: { id: user.id }, session: { access_token: "x" } }, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const user = [...auth.users.values()].find((u) => u.email === email && u.password === password);
        if (!user) return { data: {}, error: { code: "invalid_credentials", status: 400 } };
        if (!user.confirmed) return { data: {}, error: { code: "email_not_confirmed", status: 400 } };
        auth.session = user.id;
        return { data: {}, error: null };
      },
      async getClaims() {
        const user = auth.session ? auth.users.get(auth.session) : null;
        return user ? { data: { claims: { sub: user.id, email: user.email } }, error: null } : { data: null, error: null };
      },
      async signOut() {
        auth.session = null;
        return { error: null };
      },
      async resetPasswordForEmail(email: string, { redirectTo }: { redirectTo: string }) {
        auth.sentLinks.push({ email, redirectTo });
        return { data: {}, error: null };
      },
      async updateUser({ password }: { password: string }) {
        const user = auth.session ? auth.users.get(auth.session) : null;
        if (!user) return { data: {}, error: { code: "session_not_found", status: 401 } };
        if (user.password === password) return { data: {}, error: { code: "same_password", status: 422 } };
        user.password = password;
        return { data: {}, error: null };
      },
    },
    from(table: string) {
      if (table !== "profiles") throw new Error(`unexpected table ${table}`);
      return {
        // select(...).eq("id", id).maybeSingle(): RLS shows only the caller's own row.
        select: () => ({
          eq: (_column: string, id: string) => ({
            maybeSingle: async () => ({ data: id === auth.session ? (auth.profiles.get(id) ?? null) : null, error: null }),
          }),
        }),
        // update(values).eq("id", id).select("id"): RLS + the section trigger.
        update: (values: Partial<Profile>) => ({
          eq: (_column: string, id: string) => ({
            select: async () => {
              const row = auth.profiles.get(id);
              if (id !== auth.session || !row || row.status !== "active") return { data: [], error: null };
              const next = { ...row, ...values };
              if (!sectionBelongs(next.grade_id, next.section_id)) return { data: null, error: { code: "23514", message: "check_violation" } };
              auth.profiles.set(id, next);
              return { data: [{ id }], error: null };
            },
          }),
        }),
      };
    },
  };
}

async function run(action: (state: AccountFormState, form: FormData) => Promise<AccountFormState>, fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  try {
    return { state: await action(IDLE, form), redirect: null as string | null };
  } catch (error) {
    if (error instanceof Redirect) return { state: null, redirect: error.url };
    throw error;
  }
}

describe("account actions (Supabase Auth and the student's own profile)", () => {
  beforeEach(() => {
    auth.users.clear();
    auth.profiles.clear();
    auth.sentLinks.length = 0;
    auth.session = null;
    auth.confirmEmail = true;
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://stagingprojectref0000.supabase.co");
    vi.stubEnv("STUDENT_ACCOUNTS_PROJECT_REF", "stagingprojectref0000");
  });

  it("does nothing while accounts are off for this project", async () => {
    const actions = await import("@/lib/accounts/actions");
    vi.stubEnv("STUDENT_ACCOUNTS_PROJECT_REF", "tzhafbydypuwxeaxaumg"); // the shared project's ref, while connected to another
    const result = await run(actions.signUp.bind(null, "fr"), { email: "amel@example.test", password: "correct horse", password_confirm: "correct horse" });
    expect(result.state).toEqual({ status: "error", error: "disabled" });
    expect(auth.users.size).toBe(0);
  });

  it("sign-up: validates the form, then asks to confirm the e-mail with a link back to onboarding", async () => {
    const { signUp } = await import("@/lib/accounts/actions");
    const action = signUp.bind(null, "fr");
    expect((await run(action, { email: "not-an-email", password: "correct horse", password_confirm: "correct horse" })).state).toMatchObject({ error: "email_invalid" });
    expect((await run(action, { email: "amel@example.test", password: "short", password_confirm: "short" })).state).toMatchObject({ error: "password_short" });
    expect((await run(action, { email: "amel@example.test", password: "correct horse", password_confirm: "correct horses" })).state).toMatchObject({ error: "password_mismatch" });
    expect(auth.users.size).toBe(0);

    const sent = await run(action, { email: " Amel@Example.test ", password: "correct horse", password_confirm: "correct horse" });
    expect(sent.state).toEqual({ status: "sent", email: "amel@example.test" });
    expect(auth.sentLinks[0].redirectTo).toBe("https://staging.example/fr/auth/confirm?next=%2Ffr%2Fonboarding");
    // Signing up again with the same address answers the same way (no account enumeration).
    expect((await run(action, { email: "amel@example.test", password: "other pass", password_confirm: "other pass" })).state).toEqual({ status: "sent", email: "amel@example.test" });
  });

  it("sign-up without e-mail confirmation goes straight to onboarding", async () => {
    const { signUp } = await import("@/lib/accounts/actions");
    auth.confirmEmail = false;
    const result = await run(signUp.bind(null, "en"), { email: "badr@example.test", password: "correct horse", password_confirm: "correct horse" });
    expect(result.redirect).toBe("/en/onboarding");
  });

  it("sign-in: refuses wrong passwords and unconfirmed addresses, then starts with onboarding", async () => {
    const { signIn } = await import("@/lib/accounts/actions");
    auth.users.set("u1", { id: "u1", email: "amel@example.test", password: "correct horse", confirmed: false });
    auth.profiles.set("u1", { grade_id: null, section_id: null, status: "active", locale: "en" });
    const action = signIn.bind(null, "fr");
    expect((await run(action, { email: "amel@example.test", password: "wrong" })).state).toMatchObject({ error: "invalid_credentials" });
    expect((await run(action, { email: "amel@example.test", password: "correct horse" })).state).toMatchObject({ error: "email_not_confirmed" });
    auth.users.get("u1")!.confirmed = true;
    expect((await run(action, { email: "amel@example.test", password: "correct horse", next: "/fr/explorer/freshman" })).redirect).toBe(
      "/fr/onboarding?next=%2Ffr%2Fexplorer%2Ffreshman",
    );
  });

  it("onboarding: a grade with sections asks for one of its sections; a wrong section is refused and nothing is saved", async () => {
    const { chooseGrade, chooseSection } = await import("@/lib/accounts/actions");
    auth.users.set("u1", { id: "u1", email: "amel@example.test", password: "x", confirmed: true });
    auth.profiles.set("u1", { grade_id: null, section_id: null, status: "active", locale: "en" });
    auth.session = "u1";

    expect((await run(chooseGrade.bind(null, "fr"), {})).state).toMatchObject({ error: "grade_required" });
    expect((await run(chooseGrade.bind(null, "fr"), { grade: "baccalaureate" })).redirect).toBe("/fr/onboarding?grade=baccalaureate");
    expect(auth.profiles.get("u1")).toMatchObject({ grade_id: null, section_id: null });

    expect((await run(chooseSection.bind(null, "fr"), { grade: "baccalaureate", section: "sciences" })).state).toMatchObject({ error: "unknown_section" });
    expect((await run(chooseSection.bind(null, "fr"), { grade: "baccalaureate" })).state).toMatchObject({ error: "section_required" });
    expect(auth.profiles.get("u1")).toMatchObject({ grade_id: null, section_id: null });

    const saved = await run(chooseSection.bind(null, "fr"), { grade: "baccalaureate", section: "sciences_tech" });
    expect(saved.redirect).toBe("/fr/explorer/baccalaureate?section=sciences_tech");
    expect(auth.profiles.get("u1")).toEqual({ grade_id: 7, section_id: 8, status: "active", locale: "fr" });
  });

  it("onboarding: a grade without sections is saved at once, and changing grade clears the old section", async () => {
    const { chooseGrade } = await import("@/lib/accounts/actions");
    auth.users.set("u1", { id: "u1", email: "amel@example.test", password: "x", confirmed: true });
    auth.profiles.set("u1", { grade_id: 7, section_id: 8, status: "active", locale: "fr" });
    auth.session = "u1";
    expect((await run(chooseGrade.bind(null, "en"), { grade: "freshman" })).redirect).toBe("/en/explorer/freshman");
    expect(auth.profiles.get("u1")).toMatchObject({ grade_id: 4, section_id: null, locale: "en" });
  });

  it("onboarding needs a session, and a suspended account cannot change its choice", async () => {
    const { chooseSection } = await import("@/lib/accounts/actions");
    expect((await run(chooseSection.bind(null, "fr"), { grade: "baccalaureate", section: "maths" })).state).toMatchObject({ error: "session_missing" });
    auth.users.set("u9", { id: "u9", email: "s@example.test", password: "x", confirmed: true });
    auth.profiles.set("u9", { grade_id: null, section_id: null, status: "suspended", locale: "en" });
    auth.session = "u9";
    expect((await run(chooseSection.bind(null, "fr"), { grade: "baccalaureate", section: "maths" })).state).toMatchObject({ error: "save_failed" });
    expect(auth.profiles.get("u9")).toMatchObject({ grade_id: null, section_id: null });
  });

  it("two students each keep their own choice, and each starts on it after signing in", async () => {
    const { signIn, signOut, chooseGrade, chooseSection } = await import("@/lib/accounts/actions");
    for (const [id, email] of [["a", "amel@example.test"], ["b", "badr@example.test"]]) {
      auth.users.set(id, { id, email, password: "correct horse", confirmed: true });
      auth.profiles.set(id, { grade_id: null, section_id: null, status: "active", locale: "en" });
    }
    const signInAs = (email: string) => run(signIn.bind(null, "fr"), { email, password: "correct horse" });

    expect((await signInAs("amel@example.test")).redirect).toBe("/fr/onboarding");
    await run(chooseGrade.bind(null, "fr"), { grade: "baccalaureate" });
    await run(chooseSection.bind(null, "fr"), { grade: "baccalaureate", section: "sciences_tech" });
    await run(async () => signOut("fr").then(() => IDLE), {});

    expect((await signInAs("badr@example.test")).redirect).toBe("/fr/onboarding");
    await run(chooseSection.bind(null, "fr"), { grade: "sophomore", section: "lettres" });
    await run(async () => signOut("fr").then(() => IDLE), {});

    expect((await signInAs("amel@example.test")).redirect).toBe("/fr/explorer/baccalaureate?section=sciences_tech");
    await run(async () => signOut("fr").then(() => IDLE), {});
    expect((await signInAs("badr@example.test")).redirect).toBe("/fr/explorer/sophomore?section=lettres");
    expect(auth.profiles.get("a")).toMatchObject({ grade_id: 7, section_id: 8 });
    expect(auth.profiles.get("b")).toMatchObject({ grade_id: 5, section_id: 2 });
  });

  it("password reset: same answer for any address; a new password needs a session and must differ", async () => {
    const { requestPasswordReset, updatePassword } = await import("@/lib/accounts/actions");
    const sent = await run(requestPasswordReset.bind(null, "en"), { email: "nobody@example.test" });
    expect(sent.state).toEqual({ status: "sent", email: "nobody@example.test" });
    expect(auth.sentLinks[0].redirectTo).toBe("https://staging.example/en/auth/confirm?next=%2Fen%2Freset-password");

    const update = updatePassword.bind(null, "en");
    expect((await run(update, { password: "new password", password_confirm: "new password" })).state).toMatchObject({ error: "session_missing" });
    auth.users.set("u1", { id: "u1", email: "amel@example.test", password: "old password", confirmed: true });
    auth.session = "u1";
    expect((await run(update, { password: "old password", password_confirm: "old password" })).state).toMatchObject({ error: "same_password" });
    expect((await run(update, { password: "new password", password_confirm: "new password" })).redirect).toBe("/en/account?password=updated");
  });
});
