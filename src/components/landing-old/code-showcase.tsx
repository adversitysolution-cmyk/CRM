"use client"

import * as React from "react"
import { Terminal, Copy, Check } from "lucide-react"

export function CodeShowcase() {
  const [activeTab, setActiveTab] = React.useState<"curl-get" | "curl-post" | "response">("curl-get")
  const [copied, setCopied] = React.useState(false)

  const snippets = {
    "curl-get": `# Fetch leads with date range filtering & format selection
curl -H "Authorization: Bearer lh_live_7a8f9c1e2b3d4f..." \\
  "https://crm.yourdomain.com/api/v1/leads?from=2026-09-01&format=json"`,

    "curl-post": `# Ingest lead from any custom backend or website form
curl -X POST https://crm.yourdomain.com/api/hooks/YOUR_SOURCE_TOKEN \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Sarah Connor",
    "email": "sarah@cyberdyne.io",
    "phone": "+14155550192",
    "plan": "Enterprise"
  }'`,

    response: `{
  "ok": true,
  "received": 1,
  "lead": {
    "id": "cmuc7vjwb000m4h6bx1pphmf8",
    "name": "Sarah Connor",
    "email": "sarah@cyberdyne.io",
    "phone": "+14155550192",
    "source": "Website Pricing Form",
    "data": { "plan": "Enterprise" },
    "receivedAt": "2026-09-22T05:22:18.041Z"
  }
}`,
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(snippets[activeTab])
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <section id="api" className="py-14 sm:py-16 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Text */}
          <div className="lg:col-span-5 space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
              Developer Pipeline
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
              Clean REST API & Universal Webhooks
            </h2>
            <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">
              Integrate LeadHub directly into your existing reporting dashboards, data pipelines, or automated customer outreach with token authentication.
            </p>

            <div className="space-y-3 pt-2">
              <div className="rounded-xl border border-[#E2DFD8] bg-white p-3.5">
                <div className="text-xs font-bold text-neutral-900">Universal Ingest Endpoint</div>
                <div className="text-xs text-neutral-600 mt-0.5">
                  Accepts JSON, multipart/form-data, and urlencoded form bodies.
                </div>
              </div>

              <div className="rounded-xl border border-[#E2DFD8] bg-white p-3.5">
                <div className="text-xs font-bold text-neutral-900">Scoped API Keys</div>
                <div className="text-xs text-neutral-600 mt-0.5">
                  SHA-256 hashed keys with automatic rate limiting and last-used timestamps.
                </div>
              </div>

              <div className="rounded-xl border border-[#E2DFD8] bg-white p-3.5">
                <div className="text-xs font-bold text-neutral-900">Direct Spreadsheet Streaming</div>
                <div className="text-xs text-neutral-600 mt-0.5">
                  Pass <code className="font-mono text-neutral-900">&format=xlsx</code> to stream formatted Excel spreadsheets directly.
                </div>
              </div>
            </div>
          </div>

          {/* Right Code Window */}
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-2xl border border-neutral-800 bg-[#14161F] shadow-lg">
              {/* Terminal Header */}
              <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-3 bg-[#0F1118]">
                <div className="flex items-center gap-2">
                  <Terminal className="size-4 text-neutral-400" />
                  <span className="text-xs font-mono text-neutral-400">cURL / bash</span>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-1 rounded-lg border border-neutral-800 bg-neutral-900/60 p-0.5">
                  <button
                    onClick={() => setActiveTab("curl-get")}
                    className={`rounded px-2.5 py-1 text-xs font-mono transition-all ${
                      activeTab === "curl-get"
                        ? "bg-neutral-800 text-white font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    GET /leads
                  </button>
                  <button
                    onClick={() => setActiveTab("curl-post")}
                    className={`rounded px-2.5 py-1 text-xs font-mono transition-all ${
                      activeTab === "curl-post"
                        ? "bg-neutral-800 text-white font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    POST /webhook
                  </button>
                  <button
                    onClick={() => setActiveTab("response")}
                    className={`rounded px-2.5 py-1 text-xs font-mono transition-all ${
                      activeTab === "response"
                        ? "bg-neutral-800 text-white font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    Response
                  </button>
                </div>

                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1 text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
                >
                  {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
                  <span className="font-mono text-[11px]">{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>

              {/* Code Body */}
              <div className="p-5 font-mono text-xs overflow-x-auto leading-relaxed text-neutral-200">
                <pre>{snippets[activeTab]}</pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
