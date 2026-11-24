import { CloudOff, PlugZap } from "lucide-react";
import { EmptyState } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import type { LoadFailure } from "@/lib/catalogue/types";
import { RetryButton } from "./retry-button";

/**
 * Shown in place of catalogue content when Supabase is not configured or cannot be reached.
 * Uses the design's empty-state pattern; never falls back to sample content.
 */
export async function LoadFailed({ failure, className }: { failure: LoadFailure; className?: string }) {
  const { t } = await getI18n();
  if (failure.reason === "not_configured") {
    return (
      <EmptyState
        icon={PlugZap}
        title={t.states.notConfiguredTitle}
        body={t.states.notConfiguredBody}
        className={className}
      />
    );
  }
  return (
    <EmptyState
      icon={CloudOff}
      title={t.states.unavailableTitle}
      body={t.states.unavailableBody}
      action={<RetryButton label={t.states.retry} />}
      className={className}
    />
  );
}
