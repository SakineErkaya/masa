"use client";

import type { GuestClosed } from "@repo/shared/ordering";
import { useState } from "react";

// The thank-you shows once per closed sitting: "Menüye dön" remembers which one was seen, so a
// reload or a second look at the phone doesn't bring it back
export function useClosedNotice(slug: string, code: string | null, closed: GuestClosed | null) {
  const key = `masa:closed:${slug}:${code}`;
  // What this page has dismissed; storage covers the earlier visits
  const [dismissed, setDismissed] = useState<string | null>(null);
  const isOpen = closed !== null && closed.closedAt !== dismissed && read(key) !== closed.closedAt;
  return {
    isOpen,
    dismiss() {
      if (!closed) return;
      setDismissed(closed.closedAt);
      write(key, closed.closedAt);
    },
  };
}

// Browsers may refuse storage (private mode): then it is remembered as long as the page
function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Kept in the page's state
  }
}
