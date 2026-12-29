import type { Work } from "./works";

export const IMAGE_STEPS = ["foto", "medidas", "colores", "retoques", "tejer"] as const;
export type ImageStep = (typeof IMAGE_STEPS)[number];
export const FABRIC_STEPS = ["inicio", "vueltas", "medida", "tejer"] as const;
export type FabricStep = (typeof FABRIC_STEPS)[number];

export const imageStep = (v: unknown): ImageStep =>
  IMAGE_STEPS.find((step) => step === v) ?? "foto";

export const fabricStep = (v: unknown): FabricStep =>
  FABRIC_STEPS.find((step) => step === v) ?? "vueltas";

/** A work with progress opens on the knitting; any other, where it was left. */
export function workLink(
  work: Work,
):
  | { to: "/imagen"; search: { paso: ImageStep } }
  | { to: "/tejidos"; search: { paso: FabricStep } } {
  const step = work.started ? "tejer" : work.step;
  return work.mode === "image"
    ? { to: "/imagen", search: { paso: imageStep(step) } }
    : { to: "/tejidos", search: { paso: fabricStep(step) } };
}

/** Old links numbered the steps; the number also counts when it arrives as text. */
const numbered = <T>(steps: readonly T[], v: unknown): T | null =>
  steps.find((_, i) => v === i || v === String(i)) ?? null;

export const oldImageLink = (phase: unknown): ImageStep | null =>
  numbered<ImageStep>(["foto", "colores", "tejer"], phase);

export const oldFabricLink = (etapa: unknown): FabricStep | null =>
  numbered<FabricStep>(["vueltas", "tejer"], etapa);
