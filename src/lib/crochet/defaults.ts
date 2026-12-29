import { demoLayer, demoPattern, DEMO_PALETTE } from "./demo";
import { patternShape } from "./compilation-result";
import { inputMarks } from "./recalculation";
import type { Project, Settings } from "./types";

export const NEW_PROJECT_NAME = "Mi nuevo patrón";

export function defaultProject(): Project {
  const settings: Settings = { cols: 64, rows: 64, stitch: "sc", gaugeStitches: 18, gaugeRows: 20, reading: "zigzag", start: "br" };
  const project: Project = {
    version: 1,
    name: "Jardín de tulipanes",
    settings,
    layers: [demoLayer()],
    compile: {
      brightness: 0, contrast: 0, saturation: 0, sharpen: 0, smoothing: 0, posterize: 0,
      resample: "area", colors: 6, quantizer: "kmeans", autoPalette: false,
      dither: "none", ditherStrength: 50, background: "#ffffff",
    },
    palette: DEMO_PALETTE.map(c=>({...c})),
    pattern: { ...demoPattern(), madeFor: patternShape(settings) },
    progress: { mode: "row", step: 5, position: 0 },
  };
  // The example is up to date from the start: a change to it is noticed, and it is not retouched.
  project.pattern!.madeWith = inputMarks(project);
  return project;
}

export const uid = () => Math.random().toString(36).slice(2, 10);

const NAMES = ["Crema", "Terracota", "Azul Marino", "Salvia", "Mostaza", "Carbón", "Rosa Viejo", "Arena", "Vino", "Petróleo"];
export const colorName = (i: number) => NAMES[i] ?? `Color ${i + 1}`;

/** A project with nothing in it yet, ready to receive a photo. */
export const emptyProject = (): Project => ({
  ...defaultProject(),
  name: NEW_PROJECT_NAME,
  layers: [],
  pattern: null,
  palette: [],
  progress: { mode: "row", step: 5, position: 0 },
});
