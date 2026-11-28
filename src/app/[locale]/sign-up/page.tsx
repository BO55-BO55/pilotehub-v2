import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountPage, FormSkeleton } from "@/components/account/account-ui";
import { SignUpForm } from "@/components/account/forms";
import { getI18n } from "@/i18n";
import { signUp } from "@/lib/accounts/actions";
import { accountsEnabled } from "@/lib/accounts/gate";
import { getStudent } from "@/lib/accounts/student";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.account.signUpTitle, robots: { index: false } };
}

/**
 * Create a student account (Supabase Auth, e-mail + password). The database trigger creates the
 * student profile; the e-mail link brings the student back to onboarding (grade, then section).
 */
export default async function SignUpPage() {
  if (!accountsEnabled()) notFound();
  const { t } = await getI18n();
  return (
    <AccountPage title={t.account.signUpTitle} lead={t.account.signUpLead}>
      <Suspense fallback={<FormSkeleton />}>
        <SignUpContent />
      </Suspense>
    </AccountPage>
  );
}

async function SignUpContent() {
  const { locale, t, path } = await getI18n();
  if (await getStudent()) redirect(path("/account"));
  return <SignUpForm action={signUp.bind(null, locale)} t={t.account} signInHref={path("/sign-in")} />;
}
