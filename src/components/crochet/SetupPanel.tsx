import { useState } from "react";
import { Ruler } from "lucide-react";
import type { Corner, ReadingMode, Settings, StitchId } from "@/lib/crochet/types";
import { STITCHES, cellRatio, passesPerRow } from "@/lib/crochet/stitches";
import { Field, NativeSelect, Section } from "./ui";

export function SetupPanel({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  const preset = STITCHES.find((s) => s.id === settings.stitch);
  const ratio = cellRatio(settings);
  return (
    <Section title="Tejido y puntada" icon={<Ruler className="h-4 w-4 text-primary" />}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Columnas (puntos)"><NumberField value={settings.cols} max={400} onChange={(v) => set("cols", v)} /></Field>
        <Field label="Filas"><NumberField value={settings.rows} max={400} onChange={(v) => set("rows", v)} /></Field>
      </div>
      <Field label="Tipo de puntada" hint={preset?.note ?? ""}>
        <NativeSelect<StitchId> value={settings.stitch} onChange={(v) => onChange({ ...settings, stitch: v, reading: v === "c2c" ? "diagonal" : settings.reading === "diagonal" ? "zigzag" : settings.reading })}
          options={STITCHES.map((s) => ({ value: s.id, label: s.label }))} />
      </Field>
      {settings.stitch === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Puntos en 10 cm"><NumberField value={settings.gaugeStitches} max={100} onChange={(v) => set("gaugeStitches", v)} /></Field>
          <Field label="Filas en 10 cm"><NumberField value={settings.gaugeRows} max={100} onChange={(v) => set("gaugeRows", v)} /></Field>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Lectura">
          <NativeSelect<ReadingMode> value={settings.reading} onChange={(v) => set("reading", v)} options={[
            { value: "zigzag", label: "Zigzag (ida y vuelta)" }, { value: "linear", label: "Lineal" }, { value: "diagonal", label: "Diagonal (C2C)" },
          ]} />
        </Field>
        <Field label="Esquina de inicio">
          <NativeSelect<Corner> value={settings.start} onChange={(v) => set("start", v)} options={[
            { value: "br", label: "Abajo derecha" }, { value: "bl", label: "Abajo izquierda" }, { value: "tr", label: "Arriba derecha" }, { value: "tl", label: "Arriba izquierda" },
          ]} />
        </Field>
      </div>
      <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
        Proporción de celda 1 : {ratio.toFixed(2)} · {settings.cols * settings.rows} puntos
        {passesPerRow(settings) > 1 && ` · ${settings.rows * 2} pasadas reales`}
      </p>
    </Section>
  );
}

/** Applies valid numbers as they are typed; an empty or out-of-range text is only resolved on leaving the field. */
function NumberField({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = (next: number) => { if (next !== value) onChange(next); };
  const type = (text: string) => {
    setDraft(text);
    const n = Number(text);
    if (Number.isInteger(n) && n >= 1 && n <= max) apply(n);
  };
  const commit = () => {
    const n = Number(draft);
    setDraft(null);
    if (draft?.trim() && Number.isFinite(n)) apply(Math.max(1, Math.min(max, Math.round(n))));
  };
  return <input className="field" type="number" min={1} max={max} value={draft ?? value} onChange={(e) => type(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}
