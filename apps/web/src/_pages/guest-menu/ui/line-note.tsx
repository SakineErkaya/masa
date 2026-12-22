import { MAX_NOTE_LENGTH } from "@repo/shared/ordering";
import { useRef, useState } from "react";

type LineNoteProps = {
  dishName: string;
  note: string;
  onSave: (note: string) => void;
};

// "Not ekle" under a line of the list: a word for the kitchen. Saved when the field is left
// or Enter is pressed; Escape keeps the old note.
export function LineNote({ dishName, note, onSave }: LineNoteProps) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={note ? `${dishName} notunu değiştir: ${note}` : `${dishName} için not ekle`}
        className="mt-1 max-w-full rounded-sm text-left text-sm wrap-break-word underline decoration-current/35 underline-offset-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        {note ? `“${note}”` : "Not ekle"}
      </button>
    );
  }

  function finish() {
    if (!cancelled.current) onSave(input.current?.value ?? note);
    cancelled.current = false;
    setEditing(false);
  }

  return (
    <input
      ref={input}
      // The keyboard opens with the field, where the tap was
      autoFocus
      defaultValue={note}
      maxLength={MAX_NOTE_LENGTH}
      enterKeyHint="done"
      placeholder="Ör. soğansız, sos ayrı"
      aria-label={`${dishName} için not`}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === "Enter") input.current?.blur();
        if (event.key === "Escape") {
          // The sheet would close on Escape too: here it only leaves the field
          event.stopPropagation();
          cancelled.current = true;
          input.current?.blur();
        }
      }}
      // 16 px: iPhone zooms into smaller fields
      className="mt-1.5 h-10 w-full rounded-lg border bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-ring"
    />
  );
}
