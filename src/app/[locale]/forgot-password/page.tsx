import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountPage } from "@/components/account/account-ui";
import { ForgotPasswordForm } from "@/components/account/forms";
import { getI18n } from "@/i18n";
import { requestPasswordReset } from "@/lib/accounts/actions";
import { accountsEnabled } from "@/lib/accounts/gate";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.account.forgotTitle, robots: { index: false } };
}

/** Ask for a password-reset link. The answer is the same whether or not the address has an account. */
export default async function ForgotPasswordPage() {
  if (!accountsEnabled()) notFound();
  const { locale, t, path } = await getI18n();
  return (
    <AccountPage title={t.account.forgotTitle} lead={t.account.forgotLead} backHref="/sign-in">
      <ForgotPasswordForm action={requestPasswordReset.bind(null, locale)} t={t.account} signInHref={path("/sign-in")} />
    </AccountPage>
  );
}
