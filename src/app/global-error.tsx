"use client";

/**
 * Last-resort boundary that replaces the root layout when it fails.
 * Kept dependency-free on purpose (no design-system or dictionary imports, inline styles), so it
 * is bilingual in place: French first (the default language), then English.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body style={{ fontFamily: "system-ui, sans-serif", color: "#0e1a2b", padding: "64px 16px", textAlign: "center" }}>
        <h1 style={{ fontSize: 20 }}>Une erreur s&apos;est produite</h1>
        <p style={{ color: "#55657a" }}>Réessaie dans un instant.</p>
        <p lang="en" style={{ color: "#55657a", fontSize: 14 }}>
          Something went wrong. Please try again in a moment.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{ marginTop: 16, height: 52, padding: "0 20px", borderRadius: 12, border: 0, background: "#1f63e0", color: "#fff", fontWeight: 600 }}
        >
          Réessayer / Try again
        </button>
      </body>
    </html>
  );
}
