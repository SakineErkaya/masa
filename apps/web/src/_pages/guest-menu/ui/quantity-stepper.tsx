import { MAX_LINE_QUANTITY } from "@repo/shared/ordering";
import { Button } from "@repo/ui/components/button";
import { MinusIcon, PlusIcon } from "lucide-react";

type QuantityStepperProps = {
  name: string;
  value: number;
  // 0 in the list, where one less than 1 removes the line
  min: number;
  onChange: (value: number) => void;
};

export function QuantityStepper({ name, value, min, onChange }: QuantityStepperProps) {
  return (
    <div
      role="group"
      aria-label={`${name} adedi`}
      className="flex shrink-0 items-center rounded-full border border-input"
    >
      <Button
        variant="ghost"
        className="size-11 rounded-full"
        aria-label="Azalt"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <MinusIcon />
      </Button>
      <output className="min-w-6 text-center text-lg font-bold tabular-nums">{value}</output>
      <Button
        variant="ghost"
        className="size-11 rounded-full"
        aria-label="Artır"
        disabled={value >= MAX_LINE_QUANTITY}
        onClick={() => onChange(value + 1)}
      >
        <PlusIcon />
      </Button>
    </div>
  );
}
