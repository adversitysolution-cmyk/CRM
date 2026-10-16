"use client"

// Last-resort boundary: replaces the whole page, so it carries its own <html> and inline styles.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", color: "#0b1020", background: "#fff" }}>
        <div role="alert" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 16, textAlign: "center" }}>
          <span aria-hidden style={{ width: 36, height: 36, borderRadius: 999, background: "#e11d1d" }} />
          <h1 style={{ fontSize: 24, margin: 0 }}>We couldn’t load this page</h1>
          <p style={{ maxWidth: 420, margin: 0, color: "#5b6480", lineHeight: 1.6, fontSize: 14 }}>This is usually temporary. Please try again in a moment.</p>
          <button onClick={reset} style={{ background: "#1212c8", color: "#fff", border: 0, borderRadius: 12, padding: "10px 20px", fontWeight: 600, cursor: "pointer" }}>Try again</button>
          {error.digest && <p style={{ fontSize: 11, color: "#5b6480", margin: 0 }}>Reference: {error.digest}</p>}
        </div>
      </body>
    </html>
  )
}
