import { Ruler } from "lucide-react";
import type { Corner, ReadingMode, Settings, StitchId } from "@/lib/crochet/types";
import { STITCHES, cellRatio, passesPerRow } from "@/lib/crochet/stitches";
import { sampleOf, settingsSize, sizeLabel, withSample } from "@/lib/crochet/yarn";
import { Field, NativeSelect, NumberField, Section, TypicalValueButton } from "./ui";

export const READINGS: { value: ReadingMode; label: string }[] = [
  { value: "zigzag", label: "Zigzag (ida y vuelta)" }, { value: "linear", label: "Lineal" }, { value: "diagonal", label: "Diagonal (C2C)" },
];
export const CORNERS: { value: Corner; label: string }[] = [
  { value: "br", label: "Abajo derecha" }, { value: "bl", label: "Abajo izquierda" }, { value: "tr", label: "Arriba derecha" }, { value: "tl", label: "Arriba izquierda" },
];
/** The stitch, with the reading it asks for: C2C is read diagonally and the rest are not. */
export const withStitch = (settings: Settings, stitch: StitchId): Settings => ({
  ...settings, stitch, reading: stitch === "c2c" ? "diagonal" : settings.reading === "diagonal" ? "zigzag" : settings.reading,
});

export function SetupPanel({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  const preset = STITCHES.find((s) => s.id === settings.stitch);
  const ratio = cellRatio(settings), sample = sampleOf(settings);
  const setStitches = (stitches: number | undefined) => onChange(withSample(settings, settings.stitch, { stitches }));
  return (
    <Section title="Tejido y puntada" icon={<Ruler className="h-4 w-4 text-primary" />}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Columnas (puntos)"><NumberField value={settings.cols} max={400} onChange={(v) => set("cols", v)} /></Field>
        <Field label="Filas"><NumberField value={settings.rows} max={400} onChange={(v) => set("rows", v)} /></Field>
      </div>
      <Field label="Tipo de puntada" hint={preset?.note ?? ""}>
        <NativeSelect<StitchId> value={settings.stitch} onChange={(v) => onChange(withStitch(settings, v))}
          options={STITCHES.map((s) => ({ value: s.id, label: s.label }))} />
      </Field>
      {settings.stitch === "custom" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Puntos en 10 cm"><NumberField value={settings.gaugeStitches} max={100} onChange={(v) => set("gaugeStitches", v)} /></Field>
          <Field label="Filas en 10 cm"><NumberField value={settings.gaugeRows} max={100} onChange={(v) => set("gaugeRows", v)} /></Field>
        </div>
      ) : (
        <>
          <Field label={`${sample.unit} en 10 cm`} hint="Mídelo en una muestra tuya para afinar el tamaño y la lana.">
            <NumberField value={sample.stitches} max={100} decimals onChange={setStitches} />
          </Field>
          {sample.stitches !== sample.typicalStitches && <TypicalValueButton value={String(sample.typicalStitches)} onClick={() => setStitches(undefined)} />}
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Lectura">
          <NativeSelect<ReadingMode> value={settings.reading} onChange={(v) => set("reading", v)} options={READINGS} />
        </Field>
        <Field label="Esquina de inicio">
          <NativeSelect<Corner> value={settings.start} onChange={(v) => set("start", v)} options={CORNERS} />
        </Field>
      </div>
      <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
        Tamaño de la pieza: <b className="text-foreground">≈ {sizeLabel(settingsSize(settings))}</b><br />
        Proporción de celda 1 : {ratio.toFixed(2)} · {settings.cols * settings.rows} puntos
        {passesPerRow(settings) > 1 && ` · ${settings.rows * 2} pasadas reales`}
      </p>
    </Section>
  );
}
