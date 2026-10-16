import { ImageResponse } from "next/og"

export const runtime = "edge"
export const alt = "LeadHub CRM: every lead, one place"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg,#06061F 0%,#12128F 100%)", color: "white" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 54, height: 54, borderRadius: 54, background: "#E11D1D" }} />
          <div style={{ fontSize: 48, fontWeight: 800, letterSpacing: -1 }}>LeadHub</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>Every lead found, followed up and won.</div>
          <div style={{ fontSize: 32, color: "#B8C3F0" }}>The all-in-one CRM for teams that grow.</div>
        </div>
      </div>
    ),
    size,
  )
}
