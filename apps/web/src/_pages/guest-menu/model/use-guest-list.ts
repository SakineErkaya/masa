"use client";

import { useMemo, useSyncExternalStore } from "react";
import { addLine, savedListSchema, setNote, setQuantity, type SavedLine } from "./guest-list";

// A list from last week's dinner must not greet the guest today
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
// Copy for browsers that refuse storage (private mode, full disk): the list then lives as long as the page
const memory = new Map<string, string>();

function readRaw(key: string): string | null {
  try {
    return memory.get(key) ?? window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Anything unreadable, outdated or edited by hand counts as an empty list
function parse(raw: string | null): SavedLine[] {
  if (!raw) return [];
  try {
    const list = savedListSchema.safeParse(JSON.parse(raw));
    return list.success && Date.now() - list.data.savedAt < MAX_AGE_MS ? list.data.lines : [];
  } catch {
    return [];
  }
}

function write(key: string, lines: SavedLine[]) {
  const raw = JSON.stringify({ savedAt: Date.now(), lines });
  memory.set(key, raw);
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    // Kept in memory above
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  // The same menu open in another tab changed the list
  const onStorage = (event: StorageEvent) => {
    if (event.key) memory.delete(event.key);
    else memory.clear();
    notify();
  };
  listeners.add(notify);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}

// The guest's list, one per restaurant, kept in localStorage. Empty on the server and in the
// first render, then filled in, so server and browser HTML match.
export function useGuestList(slug: string) {
  const key = `masa:list:${slug}`;
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => null,
  );
  const lines = useMemo(() => parse(raw), [raw]);
  // Writes start from what is stored now, not from this render's copy
  const stored = () => parse(readRaw(key));
  return {
    lines,
    add: (line: SavedLine) => write(key, addLine(stored(), line)),
    setQuantity: (lineKey: string, quantity: number) => write(key, setQuantity(stored(), lineKey, quantity)),
    setNote: (lineKey: string, note: string) => write(key, setNote(stored(), lineKey, note)),
    clear: () => write(key, []),
  };
}
