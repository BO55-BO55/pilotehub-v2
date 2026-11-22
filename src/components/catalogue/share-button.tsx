"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";

/**
 * Figma document action bar "share" button: the device share sheet where available,
 * otherwise copies the page link. The result is announced to screen readers.
 */
export function ShareButton({
  title,
  labels,
}: {
  title: string;
  labels: { share: string; copied: string; copyFailed: string };
}) {
  const [status, setStatus] = useState("");

  async function share() {
    const url = window.location.href.split(/[?#]/)[0];
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus(labels.copied);
    } catch {
      setStatus(labels.copyFailed);
    }
    window.setTimeout(() => setStatus(""), 2500);
  }

  return (
    <span className="relative inline-flex">
      <IconButton icon={Share2} label={labels.share} variant="outlined" onClick={share} />
      <span
        role="status"
        className={
          status
            ? "absolute bottom-full end-0 mb-2 whitespace-nowrap rounded-control bg-ink-900 px-3 py-2 text-caption text-white"
            : "sr-only"
        }
      >
        {status}
      </span>
    </span>
  );
}
