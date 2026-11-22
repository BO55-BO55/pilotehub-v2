"use client";

import { useSearchParams } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { Icon } from "@/components/ui/icon";

/**
 * Shown when opening the file failed (the open route sends visitors back with
 * `?file=unavailable`). Read on the client so the document page itself stays static.
 */
export function FileNotice({ message }: { message: string }) {
  const params = useSearchParams();
  if (params?.get("file") !== "unavailable") return null;
  return (
    <p role="alert" className="flex items-start gap-3 rounded-card bg-danger-50 p-4 text-body-s text-ink-900">
      <Icon icon={TriangleAlert} size={22} className="text-danger-600" />
      {message}
    </p>
  );
}
