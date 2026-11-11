"use client"

import * as React from "react"

/** Names the builder needs to show what a trigger or condition points at. */
export type WhatsAppChoice = {
  id: string
  name: string
  language: string
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION"
  body: string
  variables: { index: number; label: string; example: string; source: "FIRST_NAME" | "COMPANY" | "NONE" }[]
}
export type BuilderLookups = {
  /** The WhatsApp step: whether the plan and the connected number allow it, and the templates that can be sent. */
  whatsapp: { available: boolean; reason: string | null; templates: WhatsAppChoice[] }
  forms: { id: string; name: string }[]
  sources: { id: string; name: string }[]
  pipelines: { id: string; name: string }[]
  products: { id: string; name: string }[]
  stages: { id: string; name: string; pipelineName: string }[]
}
export const emptyLookups: BuilderLookups = { whatsapp: { available: false, reason: null, templates: [] }, forms: [], sources: [], pipelines: [], products: [], stages: [] }
const Context = React.createContext<BuilderLookups>(emptyLookups)
export const LookupsProvider = Context.Provider
export const useLookups = () => React.useContext(Context)
