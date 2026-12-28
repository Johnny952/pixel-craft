import { useState } from "react";
import type { ReactNode } from "react";
import { Slider } from "@/components/ui/slider";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="label-xs">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function SliderRow({ label, value, min, max, step = 1, onChange, suffix = "" }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; suffix?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="label-xs">{label}</span>
        <span className="text-xs tabular-nums text-muted-foreground">{value}{suffix}</span>
      </div>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0] ?? min)} />
    </div>
  );
}

export function NativeSelect<T extends string>({ value, onChange, options }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[];
}) {
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Section({ title, children, icon }: { title: string; children: ReactNode; icon?: ReactNode }) {
  return (
    <section className="space-y-4 border-b border-border pb-5">
      <h3 className="flex items-center gap-2 font-sans text-sm font-semibold">{icon}{title}</h3>
      {children}
    </section>
  );
}

/** Applies valid numbers as they are typed; an empty or out-of-range text is only resolved on leaving the field. */
export function NumberField({ value, min = 1, max, decimals = false, onChange }: { value: number; min?: number; max: number; decimals?: boolean; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const round = (n: number) => (decimals ? Math.round(n * 10) / 10 : Math.round(n));
  const apply = (next: number) => { if (next !== value) onChange(next); };
  const type = (text: string) => {
    setDraft(text);
    const n = Number(text);
    if (text.trim() && round(n) === n && n >= min && n <= max) apply(n);
  };
  const commit = () => {
    const n = Number(draft);
    setDraft(null);
    if (draft?.trim() && Number.isFinite(n)) apply(Math.max(min, Math.min(max, round(n))));
  };
  return <input className="field" type="number" min={min} max={max} step={decimals ? "any" : 1} value={draft ?? value} onChange={(e) => type(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}

/** Undoes the user's own number. */
export function TypicalValueButton({ value, onClick }: { value: string; onClick: () => void }) {
  return <button type="button" className="text-xs text-primary underline underline-offset-2" onClick={onClick}>Usar valor típico ({value})</button>;
}

/** Moves the progress only when a complete number is confirmed, never while it is being typed. */
export function LineField({
  label,
  line,
  count,
  onGo,
}: {
  label: string;
  line: number;
  count: number;
  onGo: (line: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const value = Number(draft);
    setDraft(null);
    if (!draft?.trim() || !Number.isFinite(value)) return;
    const next = Math.max(0, Math.min(count - 1, Math.round(value) - 1));
    if (next !== line) onGo(next);
  };
  return (
    <input
      aria-label={label}
      className="field"
      type="number"
      value={draft ?? line + 1}
      min={1}
      max={count}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
