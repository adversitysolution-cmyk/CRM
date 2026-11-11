"use client"

import * as React from "react"
import { useReducedMotion } from "framer-motion"

/**
 * The hero picture. Leads stream in from every channel and gather in one inbox. From there each lead enters the
 * pipeline at the first stage and moves down one stage at a time, so fewer and fewer reach the end.
 * The dots ride along the curves with native SVG animation, so it stays smooth without any script running.
 */
const SOURCES = [
  { y: 56, label: "Instagram & Facebook ads", color: "#E4405F" },
  { y: 126, label: "Google Ads", color: "#4285F4" },
  { y: 196, label: "Website forms", color: "#1212C8" },
  { y: 266, label: "Google & Microsoft Forms", color: "#0F9D58" },
  { y: 336, label: "API & webhooks", color: "#7C3AED" },
] as const

const STAGES = [
  { y: 56, label: "New", note: "Waiting for a first call", count: "24", color: "#6B7280" },
  { y: 148, label: "Contacted", note: "Spoken to, next step set", count: "16", color: "#2563EB" },
  { y: 240, label: "Meeting booked", note: "On your calendar", count: "9", color: "#7C3AED" },
  { y: 332, label: "Won", note: "Became a customer", count: "5", color: "#059669" },
] as const

const HUB = { x: 396, y: 196 }
const SPINE_X = 672
// Every lead enters at the top of the spine and travels down it, one stage at a time.
const ENTRY = `M ${HUB.x + 62} ${HUB.y} C 540 ${HUB.y}, 590 ${STAGES[0].y}, ${SPINE_X} ${STAGES[0].y}`
const ROUTES = STAGES.map((_, index) => ENTRY + STAGES.slice(1, index + 1).map((stage) => ` L ${SPINE_X} ${stage.y}`).join(""))

export function LeadFlowScene() {
  const reduce = useReducedMotion()
  return (
    <div className="relative mx-auto w-full max-w-[980px]">
      <div aria-hidden className="pointer-events-none absolute -inset-x-10 -inset-y-6 rounded-[44px] bg-[radial-gradient(60%_60%_at_50%_40%,rgba(18,18,200,0.14),transparent_70%)]" />
      <div className="relative overflow-hidden rounded-[28px] border border-white/70 bg-white/85 p-3 shadow-[0_40px_90px_-40px_rgba(18,18,200,0.45)] backdrop-blur sm:p-5">
        <div className="flex items-center gap-1.5 px-2 pb-3">
          <span className="size-2.5 rounded-full bg-[#FF5F57]" />
          <span className="size-2.5 rounded-full bg-[#FEBC2E]" />
          <span className="size-2.5 rounded-full bg-[#28C840]" />
          <span className="ml-3 hidden rounded-md bg-[#F1F4FF] px-3 py-1 text-[11px] font-semibold text-[#5B6480] sm:inline">Live lead flow</span>
        </div>
        <svg viewBox="0 0 960 392" role="img" aria-label="Leads from ads, forms and APIs gather in one inbox, then move through the pipeline one stage at a time: New, Contacted, Meeting booked, Won" className="h-auto w-full">
          <defs>
            <linearGradient id="hub-fill" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#1A1AE0" />
              <stop offset="100%" stopColor="#0C0C9E" />
            </linearGradient>
            <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>

          {/* Curves: sources -> inbox */}
          {SOURCES.map((source, index) => (
            <path key={source.label} id={`in-${index}`} d={`M 268 ${source.y} C 330 ${source.y}, 336 ${HUB.y}, ${HUB.x - 62} ${HUB.y}`} fill="none" stroke="#C9D3F5" strokeWidth="1.6" />
          ))}

          {/* The pipeline spine, and the entry curve into it */}
          <path d={ENTRY} fill="none" stroke="#C9D3F5" strokeWidth="1.6" />
          <line x1={SPINE_X} x2={SPINE_X} y1={STAGES[0].y} y2={STAGES[3].y} stroke="#C9D3F5" strokeWidth="1.6" />
          {ROUTES.map((route, index) => (
            <path key={index} id={`route-${index}`} d={route} fill="none" stroke="none" />
          ))}

          {/* Source chips */}
          {SOURCES.map((source) => (
            <g key={source.label}>
              <rect x="14" y={source.y - 23} width="254" height="46" rx="14" fill="#fff" stroke="#DCE3F5" />
              <circle cx="38" cy={source.y} r="7" fill={source.color} />
              <text x="56" y={source.y + 4.5} fontSize="13" fontWeight="700" fill="#243053">{source.label}</text>
            </g>
          ))}

          {/* Inbox */}
          <circle cx={HUB.x} cy={HUB.y} r="64" fill="#1212C8" opacity="0.18" filter="url(#soft)">
            {!reduce && <animate attributeName="r" values="58;72;58" dur="3.6s" repeatCount="indefinite" />}
          </circle>
          <rect x={HUB.x - 62} y={HUB.y - 46} width="124" height="92" rx="26" fill="url(#hub-fill)" />
          <circle cx={HUB.x - 34} cy={HUB.y - 24} r="6" fill="#E11D1D" />
          <text x={HUB.x} y={HUB.y + 2} textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">Lead inbox</text>
          <text x={HUB.x} y={HUB.y + 22} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#C9D3FF">Every lead, one place</text>

          {/* Stage nodes and cards */}
          {STAGES.map((stage) => (
            <g key={stage.label}>
              <circle cx={SPINE_X} cy={stage.y} r="8" fill="#fff" stroke={stage.color} strokeWidth="3" />
              <rect x="700" y={stage.y - 30} width="246" height="60" rx="16" fill="#fff" stroke="#DCE3F5" />
              <rect x="712" y={stage.y - 17} width="6" height="34" rx="3" fill={stage.color} />
              <text x="732" y={stage.y - 3} fontSize="14" fontWeight="800" fill="#0B1020">{stage.label}</text>
              <text x="732" y={stage.y + 15} fontSize="11" fontWeight="600" fill="#6B7390">{stage.note}</text>
              <rect x="892" y={stage.y - 14} width="42" height="28" rx="14" fill={`${stage.color}1F`} />
              <text x="913" y={stage.y + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill={stage.color}>{stage.count}</text>
            </g>
          ))}

          {/* Travelling leads */}
          {!reduce && (
            <>
              {SOURCES.map((source, index) =>
                [0, 1].map((n) => (
                  <circle key={`${source.label}-${n}`} r="5.5" fill={source.color}>
                    <animateMotion dur="3.2s" begin={`${index * 0.5 + n * 1.6}s`} repeatCount="indefinite" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines="0.45 0 0.2 1">
                      <mpath href={`#in-${index}`} />
                    </animateMotion>
                    <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.85;1" dur="3.2s" begin={`${index * 0.5 + n * 1.6}s`} repeatCount="indefinite" />
                  </circle>
                )),
              )}
              {ROUTES.map((_, route) => {
                const dots = [3, 2, 2, 1][route]
                const duration = 2.6 + route * 1.1
                return Array.from({ length: dots }).map((__, n) => {
                  const begin = `${1.1 + route * 0.35 + n * (duration * 0.55)}s`
                  return (
                    <circle key={`route-${route}-${n}`} r="5.5" fill={STAGES[route].color}>
                      <animateMotion dur={`${duration}s`} begin={begin} repeatCount="indefinite" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines="0.4 0 0.2 1">
                        <mpath href={`#route-${route}`} />
                      </animateMotion>
                      <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.9;1" dur={`${duration}s`} begin={begin} repeatCount="indefinite" />
                    </circle>
                  )
                })
              })}
            </>
          )}
        </svg>
      </div>
    </div>
  )
}
