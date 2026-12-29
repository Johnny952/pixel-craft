import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePhone } from "@/hooks/use-phone";
import { defaultProject } from "@/lib/crochet/defaults";
import { addYarn } from "@/lib/crochet/palette";
import { colorCounts } from "@/lib/crochet/reading";
import type { CompileOptions, Project } from "@/lib/crochet/types";
import { useSheet } from "../shell/useSheet";
import { Field, NativeSelect } from "../ui";
import { ColorSheet } from "./ColorSheet";
import { Resettable, Slider } from "./controls";
import { Drawing } from "./Drawing";
import { StepTabs } from "./StepTabs";
import { UpdateNotice } from "./UpdateNotice";
import type { AutoCompile } from "./useAutoCompile";

type Tab = "count" | "palette" | "image" | "advanced";
const TABS: { id: Tab; label: string }[] = [
  { id: "count", label: "Cantidad" },
  { id: "palette", label: "Paleta" },
  { id: "image", label: "Imagen" },
  { id: "advanced", label: "Avanzado" },
];
const ADJUSTMENTS = [
  { key: "brightness", label: "Brillo", min: -100, max: 100, suffix: "" },
  { key: "contrast", label: "Contraste", min: -100, max: 100, suffix: "" },
  { key: "saturation", label: "Saturación", min: -100, max: 100, suffix: "" },
  { key: "sharpen", label: "Nitidez", min: 0, max: 200, suffix: "%" },
  { key: "smoothing", label: "Suavizado bilateral", min: 0, max: 10, suffix: "" },
  { key: "posterize", label: "Posterización (0: sin filtro)", min: 0, max: 16, suffix: "" },
] as const;

/** Paso «Colores». */
export function ColorsStep({
  project,
  update,
  record,
  compile,
}: {
  project: Project;
  update: (fn: (p: Project) => Project) => void;
  /** For palette changes, which Retoques can undo. */
  record: (fn: (p: Project) => Project) => void;
  compile: AutoCompile;
}) {
  const phone = usePhone();
  const [tab, setTab] = useState<Tab>("count");
  const sheet = useSheet("color");
  const [selected, setSelected] = useState<string | null>(null);
  const { pattern, palette, layers } = project;
  const options = project.compile;
  const initial = defaultProject().compile;
  const hasPhoto = layers.some((l) => l.visible);
  const counts = pattern ? colorCounts(pattern, palette.length) : [];
  const index = palette.findIndex((c) => c.id === selected);
  const set = <K extends keyof CompileOptions>(key: K, value: CompileOptions[K]) =>
    update((p) => ({ ...p, compile: { ...p.compile, [key]: value } }));
  const reset = (key: keyof CompileOptions) => set(key, initial[key]);

  const countPane = (
    <>
      <Slider
        label="Colores"
        value={options.colors}
        min={2}
        max={32}
        onChange={(v) => set("colors", v)}
        onReset={() => reset("colors")}
      />
      <Resettable reset="Restablecer paleta automática" onReset={() => reset("autoPalette")}>
        <label className="step-check">
          <input
            type="checkbox"
            checked={options.autoPalette}
            onChange={(e) => set("autoPalette", e.target.checked)}
          />
          Generar paleta automáticamente
        </label>
      </Resettable>
      <p className="step-note">
        {options.autoPalette
          ? "Se extraerán nuevos colores de la imagen."
          : palette.length
            ? "Se conservarán tus hilos y cada punto usará el color más cercano."
            : "Sin hilos todavía: la primera compilación creará la paleta desde tu imagen."}
      </p>
      <Resettable reset="Restablecer color de fondo" onReset={() => reset("background")}>
        <label className="step-check justify-between">
          Color de fondo
          <input
            type="color"
            value={options.background}
            onChange={(e) => set("background", e.target.value)}
          />
        </label>
      </Resettable>
    </>
  );

  const palettePane = (
    <>
      <div className="step-yarns">
        {palette.map((yarn, i) => (
          <button
            key={yarn.id}
            type="button"
            aria-label={`Cambiar ${yarn.name}`}
            onClick={() => {
              setSelected(yarn.id);
              sheet.show();
            }}
          >
            <span className="yarn-swatch" style={{ backgroundColor: yarn.hex }} />
            <span className="min-w-0 flex-1 truncate text-left">{yarn.name}</span>
            {pattern && <span className="step-note">{counts[i] ?? 0} pts</span>}
          </button>
        ))}
      </div>
      <Button
        variant="outline"
        className="min-h-11 shrink-0"
        disabled={palette.length >= 32}
        onClick={() => record(addYarn)}
      >
        <Plus />
        Añadir color
      </Button>
    </>
  );

  const imagePane = ADJUSTMENTS.map(({ key, ...slider }) => (
    <Slider
      key={key}
      {...slider}
      value={options[key]}
      onChange={(v) => set(key, v)}
      onReset={() => reset(key)}
    />
  ));

  const advancedPane = (
    <>
      <Resettable reset="Restablecer muestreo" onReset={() => reset("resample")}>
        <Field label="Muestreo">
          <NativeSelect
            value={options.resample}
            onChange={(v) => set("resample", v)}
            options={[
              { value: "area", label: "Promedio por celda" },
              { value: "nearest", label: "Nearest Neighbor" },
              { value: "bilinear", label: "Bilinear" },
              { value: "lanczos", label: "Lanczos" },
            ]}
          />
        </Field>
      </Resettable>
      <Resettable reset="Restablecer reducción de paleta" onReset={() => reset("quantizer")}>
        <Field label="Reducción de paleta">
          <NativeSelect
            value={options.quantizer}
            onChange={(v) => set("quantizer", v)}
            options={[
              { value: "kmeans", label: "K-Means" },
              { value: "median", label: "Median Cut" },
            ]}
          />
        </Field>
      </Resettable>
      <Resettable reset="Restablecer dithering" onReset={() => reset("dither")}>
        <Field label="Dithering">
          <NativeSelect
            value={options.dither}
            onChange={(v) => set("dither", v)}
            options={[
              { value: "none", label: "Sin tramado" },
              { value: "fs", label: "Floyd–Steinberg" },
              { value: "ordered", label: "Ordered (Bayer)" },
            ]}
          />
        </Field>
      </Resettable>
      {options.dither !== "none" && (
        <Slider
          label="Intensidad"
          value={options.ditherStrength}
          min={0}
          max={100}
          suffix="%"
          onChange={(v) => set("ditherStrength", v)}
          onReset={() => reset("ditherStrength")}
        />
      )}
    </>
  );

  return (
    <div className={phone ? "photo-step" : "photo-step photo-wide"}>
      <div className="step-drawing">
        <Drawing project={project}>
          <UpdateNotice compile={compile} />
        </Drawing>
      </div>
      <StepTabs
        // Desktop keeps the palette in the side panel, next to the yarn.
        tabs={phone ? TABS : TABS.filter((t) => (hasPhoto ? t.id !== "palette" : t.id === "count"))}
        tab={tab}
        onTab={setTab}
        pane={(id) =>
          id === "palette" ? (
            palettePane
          ) : !hasPhoto ? (
            <p className="step-note">
              Sin foto no se puede recalcular el patrón. Puedes cambiar sus hilos en Paleta.
            </p>
          ) : id === "count" ? (
            countPane
          ) : id === "image" ? (
            imagePane
          ) : (
            advancedPane
          )
        }
      />
      {sheet.open && index >= 0 && (
        <ColorSheet
          key={selected}
          project={project}
          index={index}
          update={update}
          record={record}
          onClose={() => sheet.close()}
        />
      )}
    </div>
  );
}
