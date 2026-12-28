import { Ruler } from "lucide-react";
import type { Corner, ReadingMode, Settings, StitchId } from "@/lib/crochet/types";
import { STITCHES, cellRatio, passesPerRow } from "@/lib/crochet/stitches";
import { Field, NativeSelect, Section } from "./ui";

export function SetupPanel({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  const num = (v: string, min = 1, max = 400) => Math.max(min, Math.min(max, Math.round(Number(v) || min)));
  const preset = STITCHES.find((s) => s.id === settings.stitch);
  const ratio = cellRatio(settings);
  return (
    <Section title="Tejido y puntada" icon={<Ruler className="h-4 w-4 text-primary" />}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Columnas (puntos)"><input className="field" type="number" value={settings.cols} onChange={(e) => set("cols", num(e.target.value))} /></Field>
        <Field label="Filas"><input className="field" type="number" value={settings.rows} onChange={(e) => set("rows", num(e.target.value))} /></Field>
      </div>
      <Field label="Tipo de puntada" hint={preset?.note ?? ""}>
        <NativeSelect<StitchId> value={settings.stitch} onChange={(v) => onChange({ ...settings, stitch: v, reading: v === "c2c" ? "diagonal" : settings.reading === "diagonal" ? "zigzag" : settings.reading })}
          options={STITCHES.map((s) => ({ value: s.id, label: s.label }))} />
      </Field>
      {settings.stitch === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Puntos en 10 cm"><input className="field" type="number" value={settings.gaugeStitches} onChange={(e) => set("gaugeStitches", num(e.target.value, 1, 100))} /></Field>
          <Field label="Filas en 10 cm"><input className="field" type="number" value={settings.gaugeRows} onChange={(e) => set("gaugeRows", num(e.target.value, 1, 100))} /></Field>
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
