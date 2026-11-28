import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountPage, choiceLabel, FormSkeleton } from "@/components/account/account-ui";
import { SignOutForm } from "@/components/account/forms";
import { ButtonLink } from "@/components/ui/button";
import { getI18n } from "@/i18n";
import { signOut } from "@/lib/accounts/actions";
import { accountsEnabled } from "@/lib/accounts/gate";
import { onboardingState, studentHomePath } from "@/lib/accounts/school";
import { getStudent } from "@/lib/accounts/student";
import { getSchoolOptions } from "@/lib/catalogue/queries";
import { LoadFailed } from "@/components/catalogue/load-failed";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.account.accountTitle, robots: { index: false } };
}

/** The student's account: who is signed in, their grade and section (to change), password, sign-out. */
export default async function AccountSettingsPage({ searchParams }: PageProps<"/[locale]/account">) {
  if (!accountsEnabled()) notFound();
  const { t } = await getI18n();
  return (
    <AccountPage title={t.account.accountTitle}>
      <Suspense fallback={<FormSkeleton />}>
        <AccountContent searchParams={searchParams} />
      </Suspense>
    </AccountPage>
  );
}

async function AccountContent({ searchParams }: { searchParams: PageProps<"/[locale]/account">["searchParams"] }) {
  const { locale, t, path } = await getI18n();
  const params = await searchParams;
  const student = await getStudent();
  if (!student) redirect(`${path("/sign-in")}?${new URLSearchParams({ next: path("/account") })}`);
  const options = await getSchoolOptions(locale);
  if (!options.ok) return <LoadFailed failure={options} />;
  const state = onboardingState(student.choice, options.data);
  const active = student.status === "active";

  return (
    <>
      <div aria-live="polite" role="status">
        {params.password === "updated" ? (
          <p className="rounded-control bg-success-50 px-4 py-3 text-body-s text-ink-900">{t.account.passwordUpdated}</p>
        ) : null}
      </div>

      <dl className="flex flex-col divide-y divide-line rounded-card border border-line bg-white">
        <div className="flex flex-col gap-1 p-5">
          <dt className="text-caption text-ink-600">{t.account.signedInAs}</dt>
          <dd className="break-all text-body font-semibold text-ink-900">{student.email}</dd>
        </div>
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <dt className="text-caption text-ink-600">{t.account.yourChoice}</dt>
            <dd className="text-body font-semibold text-ink-900">
              {state.status === "complete" ? choiceLabel(state) : t.account.noChoice}
            </dd>
          </div>
          {active ? (
            <ButtonLink href={path("/onboarding")} variant="tonal" size="compact">
              {state.status === "complete" ? t.account.change : t.account.choose}
            </ButtonLink>
          ) : null}
        </div>
      </dl>
      {active ? null : <p className="text-body-s text-ink-600">{t.account.suspended}</p>}

      <div className="flex flex-col gap-3">
        {state.status === "complete" ? (
          <ButtonLink href={path(studentHomePath(state))} block>
            {t.account.shortcutOpen}
          </ButtonLink>
        ) : null}
        <ButtonLink href={path("/reset-password")} variant="secondary" block>
          {t.account.changePassword}
        </ButtonLink>
        <SignOutForm action={signOut.bind(null, locale)} label={t.account.signOut} working={t.account.working} />
      </div>
    </>
  );
}
