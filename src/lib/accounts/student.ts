import "server-only";
import { connection } from "next/server";
import type { EnabledLocale } from "@/i18n/config";
import { getSchoolOptions } from "@/lib/catalogue/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { accountsEnabled } from "./gate";
import { onboardingState, type OnboardingState, type SchoolChoice, type SchoolGrade } from "./school";

/**
 * The signed-in student, read on the server for THIS request only (never cached, never shared).
 *
 * Identity comes from the verified session (`getClaims`), and the profile is read with the
 * user-scoped client, so Row Level Security returns this user's own row and nothing else.
 */

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type Student = {
  id: string;
  email: string | null;
  status: "active" | "suspended" | "deactivated";
  choice: SchoolChoice;
};

export async function readStudent(supabase: ServerClient): Promise<Student | null> {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const sub = claims?.sub;
  if (error || !claims || typeof sub !== "string") return null;
  const profile = await supabase.from("profiles").select("grade_id, section_id, status").eq("id", sub).maybeSingle();
  if (profile.error) throw new Error(`profile: ${profile.error.message}`);
  return {
    id: sub,
    email: typeof claims.email === "string" ? claims.email : null,
    status: profile.data?.status ?? "active",
    choice: { gradeId: profile.data?.grade_id ?? null, sectionId: profile.data?.section_id ?? null },
  };
}

/** The signed-in student, or null (signed out, or accounts off for this deployment). */
export async function getStudent(): Promise<Student | null> {
  if (!accountsEnabled()) return null;
  // Per-request only: keeps this out of prerenders and runtime prefetches (partialPrefetching), where
  // the Supabase client's clock reads are not allowed and per-user data must not be produced anyway.
  await connection();
  return readStudent(await createSupabaseServerClient());
}

export type StudentPlace = { student: Student; state: OnboardingState; grades: SchoolGrade[] };

/** The student with their onboarding state against the real taxonomy; null when signed out or unavailable. */
export async function getStudentPlace(locale: EnabledLocale): Promise<StudentPlace | null> {
  const student = await getStudent();
  if (!student) return null;
  const options = await getSchoolOptions(locale);
  if (!options.ok) return null;
  return { student, grades: options.data, state: onboardingState(student.choice, options.data) };
}
