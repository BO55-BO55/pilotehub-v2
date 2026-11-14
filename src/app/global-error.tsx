"use client";

/**
 * Last-resort boundary that replaces the root layout when it fails.
 * Kept dependency-free on purpose (no design-system imports, inline styles).
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", color: "#0e1a2b", padding: "64px 16px", textAlign: "center" }}>
        <h1 style={{ fontSize: 20 }}>Something went wrong</h1>
        <p style={{ color: "#55657a" }}>Please try again in a moment.</p>
        <button
          type="button"
          onClick={() => retry()}
          style={{ marginTop: 16, height: 52, padding: "0 20px", borderRadius: 12, border: 0, background: "#1f63e0", color: "#fff", fontWeight: 600 }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
