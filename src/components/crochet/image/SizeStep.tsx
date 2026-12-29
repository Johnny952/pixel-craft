import { useState } from "react";
import { usePhone } from "@/hooks/use-phone";
import { defaultProject } from "@/lib/crochet/defaults";
import { MAX_STITCHES } from "@/lib/crochet/fabric/limits";
import { keepLayerInside } from "@/lib/crochet/layers";
import { defaultReading, recalculation, withStitch } from "@/lib/crochet/recalculation";
import { cellRatio, passesPerRow, STITCHES, worldSize } from "@/lib/crochet/stitches";
import type { Corner, Layer, Project, ReadingMode, Settings, StitchId } from "@/lib/crochet/types";
import { sampleOf, settingsSize, sizeLabel, withSample } from "@/lib/crochet/yarn";
import { Field, NativeSelect, NumberField } from "../ui";
import { Resettable } from "./controls";
import { Drawing } from "./Drawing";
import { StepTabs } from "./StepTabs";

const READINGS: { value: ReadingMode; label: string }[] = [
  { value: "zigzag", label: "Zigzag (ida y vuelta)" }, { value: "linear", label: "Lineal" }, { value: "diagonal", label: "Diagonal (C2C)" },
];
const CORNERS: { value: Corner; label: string }[] = [
  { value: "br", label: "Abajo derecha" }, { value: "bl", label: "Abajo izquierda" }, { value: "tr", label: "Arriba derecha" }, { value: "tl", label: "Arriba izquierda" },
];
type Tab = "size" | "stitch" | "reading";
const TABS: { id: Tab; label: string }[] = [
  { id: "size", label: "Tamaño" },
  { id: "stitch", label: "Puntada" },
  { id: "reading", label: "Lectura" },
];
const MAX_SIDE = 400;
/** The longest a side can be beside the other; never below what it already is. */
const longest = (side: number, other: number) =>
  Math.max(side, Math.max(1, Math.min(MAX_SIDE, Math.floor(MAX_STITCHES / other))));

type World = ReturnType<typeof worldSize>;
const sameSize = (a: World, b: World) => a.width === b.width && a.height === b.height;
/** De dónde salieron unas capas acomodadas, y la cuadrícula en la que se acomodaron. */
type Start = { layers: Layer[]; world: World; placedIn: World };

/** Paso «Tamaño y puntada». */
export function SizeStep({
  project,
  update,
}: {
  project: Project;
  update: (fn: (p: Project) => Project) => void;
}) {
  const phone = usePhone();
  const [tab, setTab] = useState<Tab>("size");
  const { settings, pattern, layers } = project;
  const initial = defaultProject().settings;
  const change = (next: (s: Settings) => Settings) =>
    update((p) => ({ ...p, settings: next(p.settings) }));
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    change((s) => ({ ...s, [key]: value }));
  // Cada cambio parte de las capas como estaban al entrar: ni teclear «1», «12», «120» ni probar
  // otro tamaño las descoloca. Capas que no puso este paso en esta cuadrícula son otra partida.
  const [starts] = useState(() => new WeakMap<Layer[], Start>());
  /** Si cambia el tamaño de la cuadrícula, ninguna capa puede quedar fuera; si no, no se mueven. */
  const reshape = (next: (p: Project) => Settings) =>
    update((p) => {
      const now = worldSize(p.settings);
      const known = starts.get(p.layers);
      const start =
        known && sameSize(known.placedIn, now) ? known : { layers: p.layers, world: now };
      const settings = next(p);
      const world = worldSize(settings);
      if (sameSize(world, start.world)) return { ...p, settings, layers: start.layers };
      const placed = start.layers.map((l) => keepLayerInside(l, world));
      starts.set(placed, { ...start, placedIn: world });
      return { ...p, settings, layers: placed };
    });
  const resize = (side: "cols" | "rows", value: number) =>
    reshape((p) => ({ ...p.settings, [side]: value }));
  const gauge = (value: Partial<Pick<Settings, "gaugeStitches" | "gaugeRows">>) =>
    reshape((p) => ({ ...p.settings, ...value }));

  const { cols, rows } = settings;
  const maxCols = longest(cols, rows);
  const maxRows = longest(rows, cols);
  const full = (cols + 1) * rows > MAX_STITCHES || cols * (rows + 1) > MAX_STITCHES;
  const sample = sampleOf(settings);
  const preset = STITCHES.find((s) => s.id === settings.stitch)!;
  const hasPhoto = layers.some((l) => l.visible);
  const state = pattern && recalculation(project).state;
  const status = !pattern
    ? null
    : !hasPhoto
      ? "Sin foto, el patrón no se puede recalcular: se queda como está."
      : state === "auto"
        ? "El dibujo se actualiza al entrar en Colores."
        : state === "ask"
          ? "Hay trabajo tuyo que proteger: el dibujo se queda como está hasta que pulses «Actualizar» en Colores."
          : null;

  const sizePane = (
    <>
      <Resettable
        reset="Restablecer columnas"
        onReset={() => resize("cols", Math.min(initial.cols, maxCols))}
      >
        <Field label="Columnas (puntos)">
          <NumberField value={cols} max={maxCols} onChange={(v) => resize("cols", v)} />
        </Field>
      </Resettable>
      <Resettable
        reset="Restablecer filas"
        onReset={() => resize("rows", Math.min(initial.rows, maxRows))}
      >
        <Field label="Filas">
          <NumberField value={rows} max={maxRows} onChange={(v) => resize("rows", v)} />
        </Field>
      </Resettable>
      <p>
        Medida final: <strong>≈ {sizeLabel(settingsSize(settings))}</strong>
      </p>
      <p className="step-note">
        Proporción de celda 1 : {cellRatio(settings).toFixed(2)} ·{" "}
        {(cols * rows).toLocaleString("es")} puntos
        {passesPerRow(settings) > 1 && ` · ${rows * 2} pasadas reales`}
      </p>
      {full && <p className="step-note">Un patrón puede tener hasta 10.000 puntos.</p>}
    </>
  );

  const stitchPane = (
    <>
      <Resettable
        reset="Restablecer tipo de puntada"
        onReset={() => reshape((p) => withStitch(p, initial.stitch))}
      >
        <Field label="Tipo de puntada">
          <NativeSelect<StitchId>
            value={settings.stitch}
            onChange={(v) => reshape((p) => withStitch(p, v))}
            options={STITCHES.map((s) => ({ value: s.id, label: s.label }))}
          />
        </Field>
      </Resettable>
      <p className="step-note">{preset.note}</p>
      {settings.stitch === "custom" ? (
        <Resettable
          reset="Restablecer muestra"
          onReset={() =>
            gauge({ gaugeStitches: initial.gaugeStitches, gaugeRows: initial.gaugeRows })
          }
        >
          <div className="photo-grid">
            <Field label="Puntos en 10 cm">
              <NumberField
                value={settings.gaugeStitches}
                max={100}
                onChange={(v) => gauge({ gaugeStitches: v })}
              />
            </Field>
            <Field label="Filas en 10 cm">
              <NumberField
                value={settings.gaugeRows}
                max={100}
                onChange={(v) => gauge({ gaugeRows: v })}
              />
            </Field>
          </div>
        </Resettable>
      ) : (
        <>
          <Resettable
            reset="Restablecer muestra"
            onReset={() => change((s) => withSample(s, s.stitch, { stitches: undefined }))}
          >
            <Field label={`${sample.unit} en 10 cm`}>
              <NumberField
                value={sample.stitches}
                max={100}
                decimals
                onChange={(v) => change((s) => withSample(s, s.stitch, { stitches: v }))}
              />
            </Field>
          </Resettable>
          <p className="step-note">
            Mídelo en una muestra tuya para afinar el tamaño y la lana. Lo habitual:{" "}
            {sample.typicalStitches.toLocaleString("es")}.
          </p>
        </>
      )}
    </>
  );

  const readingPane = (
    <>
      <Resettable
        reset="Restablecer lectura"
        onReset={() =>
          update((p) => ({
            ...p,
            settings: { ...p.settings, reading: defaultReading(p, initial.reading) },
          }))
        }
      >
        <Field label="Lectura">
          <NativeSelect
            value={settings.reading}
            onChange={(v) => set("reading", v)}
            options={READINGS}
          />
        </Field>
      </Resettable>
      <Resettable reset="Restablecer esquina" onReset={() => set("start", initial.start)}>
        <Field label="Esquina de inicio">
          <NativeSelect
            value={settings.start}
            onChange={(v) => set("start", v)}
            options={CORNERS}
          />
        </Field>
      </Resettable>
    </>
  );

  return (
    <div className={phone ? "photo-step" : "photo-step photo-wide"}>
      <div className="step-drawing">
        <Drawing project={project} />
        {status && <p className="step-note px-3">{status}</p>}
      </div>
      <StepTabs
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        pane={(id) => (id === "size" ? sizePane : id === "stitch" ? stitchPane : readingPane)}
      />
    </div>
  );
}
