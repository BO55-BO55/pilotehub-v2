import { CircleUserRound } from "lucide-react";
import { IconLink } from "@/components/ui/icon-button";
import { getI18n } from "@/i18n";
import { accountsEnabled } from "@/lib/accounts/gate";

/**
 * The account entry in the desktop header and the phone top bar of Accueil and Explorer. Only when
 * accounts are on for this deployment (decided at build time for these static parts); it leads to
 * /account, which sends a signed-out visitor to sign-in. Reads no cookie, so pages stay static.
 */
export async function AccountLink({ className }: { className?: string }) {
  if (!accountsEnabled()) return null;
  const { t, path } = await getI18n();
  return <IconLink href={path("/account")} icon={CircleUserRound} label={t.nav.account} className={className} />;
}
