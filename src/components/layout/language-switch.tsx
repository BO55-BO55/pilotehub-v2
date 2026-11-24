import { Suspense } from "react";
import { getI18n } from "@/i18n";
import { LanguageSwitcher, LanguageSwitcherFallback } from "./language-switcher";

/** Language switcher for the headers: the client control inside the Suspense boundary it needs. */
export async function LanguageSwitch({ className }: { className?: string }) {
  const { locale, t } = await getI18n();
  const props = { locale, label: t.lang.label, names: t.lang.names, short: t.lang.short, className };
  return (
    <Suspense fallback={<LanguageSwitcherFallback {...props} />}>
      <LanguageSwitcher {...props} />
    </Suspense>
  );
}
