import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountPage, FormSkeleton } from "@/components/account/account-ui";
import { SignInForm } from "@/components/account/forms";
import { getI18n } from "@/i18n";
import { signIn } from "@/lib/accounts/actions";
import { accountsEnabled } from "@/lib/accounts/gate";
import { safeLocalNext } from "@/lib/accounts/school";
import { getStudent } from "@/lib/accounts/student";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.account.signInTitle, robots: { index: false } };
}

/** Sign in with e-mail and password (Supabase Auth). Off unless accounts are enabled (src/lib/accounts/gate.ts). */
export default async function SignInPage({ searchParams }: PageProps<"/[locale]/sign-in">) {
  if (!accountsEnabled()) notFound();
  const { t } = await getI18n();
  return (
    <AccountPage title={t.account.signInTitle} lead={t.account.signInLead}>
      <Suspense fallback={<FormSkeleton />}>
        <SignInContent searchParams={searchParams} />
      </Suspense>
    </AccountPage>
  );
}

async function SignInContent({ searchParams }: { searchParams: PageProps<"/[locale]/sign-in">["searchParams"] }) {
  const { locale, t, path } = await getI18n();
  const params = await searchParams;
  const next = safeLocalNext(locale, params.next);
  // Already signed in: nothing to do here.
  if (await getStudent()) redirect(next ?? path("/account"));
  return (
    <SignInForm
      action={signIn.bind(null, locale)}
      t={t.account}
      next={next}
      notice={params.error === "link" ? t.account.linkInvalid : null}
      signUpHref={path("/sign-up")}
      forgotHref={path("/forgot-password")}
    />
  );
}
