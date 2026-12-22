"use client";

import { useState } from "react";
import { ApiError } from "@/shared/api";
import { pairApi } from "../api/pair-api";
import { formatCode, isComplete } from "../model/code";

const message = (error: unknown) =>
  error instanceof ApiError && error.status !== 500 ? error.message : "Bağlanamadı; bağlantını kontrol edip yeniden dene.";

// `signedIn`: a person's session is open on this tablet and ends once it is paired
export function PairForm({ next, signedIn }: { next: string; signedIn: boolean }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const submit = async (value: string) => {
    if (pending || !isComplete(value)) return;
    setPending(true);
    setError(undefined);
    try {
      await pairApi.pair(value);
      if (signedIn) await pairApi.endPersonalSession().catch(() => undefined);
      // A full load: the kitchen page reads the new session on the server
      window.location.assign(next);
    } catch (failure) {
      setError(message(failure));
      setPending(false);
    }
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(code);
      }}
    >
      <label htmlFor="pair-code" className="text-lg text-kitchen-muted">
        Paneldeki 8 rakamlı kod
      </label>
      <input
        id="pair-code"
        value={code}
        onChange={(event) => {
          const next = formatCode(event.target.value);
          setCode(next);
          // Typing the last digit is the same as pressing the button
          if (isComplete(next)) void submit(next);
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        placeholder="0000 0000"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "pair-error" : undefined}
        disabled={pending}
        className="min-h-20 w-full rounded-xl border-2 border-white/20 bg-white/6 text-center text-5xl font-extrabold tracking-[0.12em] tabular-nums placeholder:text-white/20 focus-visible:border-white focus-visible:outline-none aria-invalid:border-ticket-late disabled:opacity-60"
      />
      {error && (
        <p id="pair-error" role="alert" className="text-lg font-semibold text-ticket-late">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || !isComplete(code)}
        className="min-h-14 rounded-xl bg-white text-xl font-extrabold text-kitchen outline-offset-4 focus-visible:outline-3 focus-visible:outline-white disabled:opacity-35"
      >
        {pending ? "Bağlanıyor" : "Bağla"}
      </button>
    </form>
  );
}
