import { useState } from "react";

export type StepItem<S extends string> = {
  id: S;
  label: string;
  /** Por qué no se puede entrar todavía. */
  disabled?: string;
};

export function StepBar<S extends string>({
  steps,
  step,
  onStep,
  label = "Pasos",
}: {
  steps: StepItem<S>[];
  step?: S;
  onStep?(step: S): void;
  label?: string;
}) {
  // El motivo se muestra al tocar y deja de valer al cambiar de paso.
  const [asked, setAsked] = useState<{ id: S; from: S | undefined } | null>(null);
  const reason =
    asked && asked.from === step ? steps.find((s) => s.id === asked.id)?.disabled : undefined;
  return (
    <nav className="work-steps border-b border-border bg-card px-2" aria-label={label}>
      <div className="flex gap-1">
        {steps.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-current={s.id === step ? "step" : undefined}
            aria-disabled={s.disabled ? true : undefined}
            className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 border-b-2 border-transparent text-sm font-semibold text-muted-foreground aria-[current=step]:border-primary aria-[current=step]:text-primary aria-disabled:opacity-50"
            onClick={() => {
              setAsked(s.disabled ? { id: s.id, from: step } : null);
              if (!s.disabled) onStep?.(s.id);
            }}
          >
            <span aria-hidden="true">{i + 1}</span>
            <span className="truncate">{s.label}</span>
          </button>
        ))}
      </div>
      {reason && (
        <p role="status" className="py-2 text-sm text-muted-foreground">
          {reason}
        </p>
      )}
    </nav>
  );
}
