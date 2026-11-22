"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

/** Re-renders the current page on the server (failed reads are only cached for seconds). */
export function RetryButton({ label }: { label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button variant="tonal" loading={pending} onClick={() => startTransition(() => router.refresh())}>
      {label}
    </Button>
  );
}
