"use client"

import { useSyncExternalStore } from "react"

// Same breakpoint as Tailwind's sm: below it, panels and modals become bottom sheets
const QUERY = "(width < 40rem)"

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

// false on the server: use it only for things that appear after a click, or the first paint will jump
export function useIsMobile() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false)
}
