import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { useId, type ComponentProps } from "react";

type FormFieldProps = ComponentProps<"input"> & {
  label: string;
  name: string;
  errors?: string[];
};

// Label + input + error message, wired for accessibility: clicking the label focuses the
// input, and screen readers announce the error together with the field (aria-describedby).
export function FormField({ label, name, errors, ...inputProps }: FormFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const error = errors?.[0];
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
