"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/surfaces";
import { en } from "@/i18n/dictionaries/en";

/**
 * Route error boundary. Production errors from Server Components arrive with a
 * generic message and a digest; the digest is shown so a report can be matched
 * to server logs. Raw messages are never displayed to users.
 */
export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="mx-auto w-full max-w-(--breakpoint-sm) px-4 pt-16">
      <EmptyState
        icon={TriangleAlert}
        title={en.states.errorTitle}
        body={en.states.errorBody}
        action={
          <Button variant="primary" onClick={() => retry()}>
            {en.states.retry}
          </Button>
        }
      />
      {digest ? <p className="text-center text-caption text-ink-400">Reference: {digest}</p> : null}
    </main>
  );
}
