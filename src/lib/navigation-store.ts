"use client"

import { useSyncExternalStore } from "react"

/**
 * Where the user just asked to go, from the moment they click until the page
 * arrives. The sidebar uses it to highlight the destination immediately and the
 * page area uses it to show a loading skeleton right away, so a slow page never
 * feels like a click that did nothing.
 */
let pending: string | null = null
const listeners = new Set<() => void>()

export const navigationStore = {
  get: () => pending,
  set(next: string | null) {
    if (next === pending) return
    pending = next
    listeners.forEach((listener) => listener())
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
}

/** The pathname (plus query) being navigated to, or null when idle. */
export function usePendingPath() {
  return useSyncExternalStore(navigationStore.subscribe, navigationStore.get, () => null)
}
