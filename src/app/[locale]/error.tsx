"use client";

import { useParams } from "next/navigation";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/surfaces";
import { defaultLocale, isEnabledLocale } from "@/i18n/config";
import { dictionaryFor } from "@/i18n/dictionary";

/**
 * Route error boundary. Production errors from Server Components arrive with a
 * generic message and a digest; the digest is shown so a report can be matched
 * to server logs. Raw messages are never displayed to users.
 * Client Components cannot use the server-side locale helper, so the language comes from the URL.
 */
export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const params = useParams<{ locale?: string }>();
  const locale = isEnabledLocale(params?.locale) ? params.locale : defaultLocale;
  const t = dictionaryFor(locale);
  const digest = error instanceof Error && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="mx-auto w-full max-w-(--breakpoint-sm) px-4 pt-16">
      <EmptyState
        icon={TriangleAlert}
        title={t.states.errorTitle}
        body={t.states.errorBody}
        action={
          <Button variant="primary" onClick={() => retry()}>
            {t.states.retry}
          </Button>
        }
      />
      {digest ? (
        <p className="text-center text-caption text-ink-400">
          {t.states.reference} : {digest}
        </p>
      ) : null}
    </main>
  );
}
