"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// What the kitchen tablet needs during service: a chime for new tickets and a screen that stays
// on. Browsers allow sound only after a tap, so both start from the "Başlat" button.
export function useService() {
  const [isStarted, setIsStarted] = useState(false);
  const [canKeepAwake, setCanKeepAwake] = useState(true);
  const audio = useRef<AudioContext | null>(null);
  const lock = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!isStarted) return;
    let stopped = false;
    async function keepAwake() {
      if (!("wakeLock" in navigator)) return setCanKeepAwake(false);
      try {
        lock.current = await navigator.wakeLock.request("screen");
        if (stopped) void lock.current.release();
      } catch {
        // Refused, for example on low battery: the screen may dim, the service goes on
        setCanKeepAwake(false);
      }
    }
    // The lock drops whenever the tab is hidden; ask again when it comes back
    const onVisible = () => {
      if (document.visibilityState === "visible") void keepAwake();
    };
    void keepAwake();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock.current?.release();
    };
  }, [isStarted]);

  useEffect(() => () => void audio.current?.close(), []);

  function start() {
    audio.current ??= new AudioContext();
    void audio.current.resume();
    setIsStarted(true);
  }

  // Two short rising notes: heard over a kitchen, not alarming
  const chime = useCallback(() => {
    const context = audio.current;
    if (!context || context.state !== "running") return;
    for (const [i, frequency] of [880, 1320].entries()) {
      const at = context.currentTime + i * 0.18;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
      tone.connect(volume).connect(context.destination);
      tone.start(at);
      tone.stop(at + 0.4);
    }
  }, []);

  return { isStarted, canKeepAwake, start, chime };
}
