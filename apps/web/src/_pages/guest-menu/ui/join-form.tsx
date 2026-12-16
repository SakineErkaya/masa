import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useId, useState, type FormEvent } from "react";
import type { Outcome } from "../model/use-table-orders";

// For the second phone at a table: the first one shows a code that skips the waiter's approval
export function JoinForm({ onJoin }: { onJoin: (code: string) => Promise<Outcome> }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const outcome = await onJoin(code);
    setPending(false);
    if (outcome.ok) return;
    setError(outcome.message);
    setCode("");
  }

  return (
    <form onSubmit={submit} className="text-base">
      <label htmlFor={id} className="font-bold">
        Masa kodunuz var mı?
      </label>
      <p id={`${id}-hint`} className="mt-0.5 text-sm">
        Masadaki arkadaşınızın ekranındaki 4 haneli kodla siparişiniz onay beklemez.
      </p>
      <div className="mt-2.5 flex gap-2">
        <Input
          id={id}
          // Number keys on phones, but still text: a code may start with 0
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder="0000"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
          aria-describedby={`${id}-hint`}
          aria-invalid={error !== "" || undefined}
          className="h-11 w-24 text-center text-lg tracking-[0.2em] tabular-nums md:text-lg"
        />
        <Button type="submit" variant="outline" className="h-11 rounded-full px-5 text-base" disabled={code.length < 4 || pending}>
          {pending ? "Bakılıyor" : "Katıl"}
        </Button>
      </div>
      <p role="alert" className="mt-1.5 text-sm font-semibold text-destructive empty:hidden">
        {error}
      </p>
    </form>
  );
}
