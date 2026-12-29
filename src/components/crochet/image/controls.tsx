import type { ReactNode } from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { RotateCcw } from "lucide-react";

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
  onReset,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange(value: number): void;
  onReset(): void;
}) {
  return (
    <div className="photo-slider">
      <div className="photo-slider-head">
        <span>
          {label}{" "}
          <span className="tabular-nums">
            {value}
            {suffix}
          </span>
        </span>
        <button type="button" aria-label={`Restablecer ${label.toLowerCase()}`} onClick={onReset}>
          Restablecer
        </button>
      </div>
      <SliderPrimitive.Root
        className="photo-track"
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v!)}
      >
        <SliderPrimitive.Track className="relative h-1.5 grow rounded-full bg-primary/20">
          <SliderPrimitive.Range className="absolute h-full rounded-full bg-primary" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb className="photo-thumb" aria-label={label} />
      </SliderPrimitive.Root>
    </div>
  );
}

/** A control with its "Restablecer" beside it: a button cannot sit inside the control's label. */
export function Resettable({
  reset,
  onReset,
  children,
}: {
  reset: string;
  onReset(): void;
  children: ReactNode;
}) {
  return (
    <div className="step-setting">
      <div className="min-w-0 flex-1">{children}</div>
      <button type="button" aria-label={reset} title={reset} onClick={onReset}>
        <RotateCcw className="size-4" />
      </button>
    </div>
  );
}
