"use client"

import * as React from "react"

/** Names the builder needs to show what a trigger or condition points at. */
export type BuilderLookups = {
  forms: { id: string; name: string }[]
  sources: { id: string; name: string }[]
  pipelines: { id: string; name: string }[]
  stages: { id: string; name: string; pipelineName: string }[]
}
export const emptyLookups: BuilderLookups = { forms: [], sources: [], pipelines: [], stages: [] }
const Context = React.createContext<BuilderLookups>(emptyLookups)
export const LookupsProvider = Context.Provider
export const useLookups = () => React.useContext(Context)
