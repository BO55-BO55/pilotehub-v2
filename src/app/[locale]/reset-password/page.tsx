import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccountPage, FormSkeleton, TextLink } from "@/components/account/account-ui";
import { ResetPasswordForm } from "@/components/account/forms";
import { getI18n } from "@/i18n";
import { updatePassword } from "@/lib/accounts/actions";
import { accountsEnabled } from "@/lib/accounts/gate";
import { getStudent } from "@/lib/accounts/student";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.account.resetTitle, robots: { index: false } };
}

/**
 * Choose a new password. Reached from the reset e-mail (whose link signs the student in through
 * /auth/confirm) or from the account page; without a session it explains and offers a new link.
 */
export default async function ResetPasswordPage() {
  if (!accountsEnabled()) notFound();
  const { t } = await getI18n();
  return (
    <AccountPage title={t.account.resetTitle} lead={t.account.resetLead} backHref="/account">
      <Suspense fallback={<FormSkeleton />}>
        <ResetPasswordContent />
      </Suspense>
    </AccountPage>
  );
}

async function ResetPasswordContent() {
  const { locale, t, path } = await getI18n();
  if (!(await getStudent())) {
    return (
      <p role="status" className="text-body text-ink-600">
        {t.account.linkInvalid} <TextLink href={path("/forgot-password")}>{t.account.forgotButton}</TextLink>
      </p>
    );
  }
  return <ResetPasswordForm action={updatePassword.bind(null, locale)} t={t.account} />;
}
