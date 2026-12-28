import { colorCounts } from "./reading";
import { physicalDimensions, physicalRatio } from "./stitches";
import type { Project, Settings, StitchId, YarnSample } from "./types";

/**
 * Starting values with medium (DK/worsted) yarn: stitches in 10 cm and metres of yarn in 10 × 10 cm.
 * They vary with the yarn, the hook and the hand, so the user can replace them. Sources in docs/revision.md.
 */
const TYPICAL: Record<StitchId, { unit: string; stitches: number; metres: number }> = {
  sc: { unit: "Puntos", stitches: 17, metres: 10.5 },
  hdc: { unit: "Puntos", stitches: 16, metres: 10.5 },
  dc: { unit: "Puntos", stitches: 16, metres: 11 },
  c2c: { unit: "Bloques", stitches: 6, metres: 12.5 },
  filet: { unit: "Mallas", stitches: 6, metres: 5 },
  mosaic: { unit: "Puntos", stitches: 17, metres: 24 },
  custom: { unit: "Puntos", stitches: 17, metres: 10.5 },
};
const BALL_METRES = 125;
/** Extra yarn for tails, foundation chain and small differences. */
export const MARGIN_PERCENT = 10;

export interface Size { width: number; height: number } // cm

export const decimal = (value: number) => value.toLocaleString("es", { maximumFractionDigits: 1 });
const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** Stitches in 10 cm and metres in 10 × 10 cm: the user's own numbers, or the typical ones. */
export function sampleOf(settings: Settings) {
  const typical = TYPICAL[settings.stitch], own = settings.yarn?.samples?.[settings.stitch];
  const stitches = settings.stitch === "custom" ? Math.max(1, settings.gaugeStitches) : own?.stitches ?? typical.stitches;
  // Smaller stitches mean more rows of thinner yarn: metres per area grow with the stitches per 10 cm.
  const typicalMetres = Math.max(0.1, oneDecimal(typical.metres * stitches / typical.stitches));
  return { unit: typical.unit, stitches, typicalStitches: typical.stitches, metres: own?.metres ?? typicalMetres, typicalMetres };
}

export function withSample(settings: Settings, stitch: StitchId, patch: YarnSample): Settings {
  const samples = settings.yarn?.samples;
  return { ...settings, yarn: { ...settings.yarn, samples: { ...samples, [stitch]: { ...samples?.[stitch], ...patch } } } };
}

/** Size in cm of a piece of physical columns × rows, as patterns store them. */
export function finishedSize(settings: Settings, cols: number, rows: number): Size {
  const cell = 10 / sampleOf(settings).stitches / (settings.stitch === "filet" ? 2 : 1);
  return { width: cols * cell, height: rows * cell * physicalRatio(settings) };
}

/** Size in cm of the piece described by the settings, before compiling it. */
export function settingsSize(settings: Settings): Size {
  const { cols, rows } = physicalDimensions(settings);
  return finishedSize(settings, cols, rows);
}

export function sizeLabel({ width, height }: Size) {
  const cm = (value: number) => decimal(value >= 10 ? Math.round(value) : Math.max(0.1, value));
  return `${cm(width)} × ${cm(height)} cm`;
}

/** Approximate metres and balls of each palette color, in palette order. */
export function yarnEstimate({ settings: live, pattern, palette }: Project) {
  if (!pattern) throw new Error("El proyecto no tiene patrón");
  const settings = { ...live, ...pattern.madeFor }, sample = sampleOf(settings);
  const size = finishedSize(settings, pattern.cols, pattern.rows);
  const perCell = size.width * size.height / pattern.cells.length * sample.metres / 100 * (1 + MARGIN_PERCENT / 100);
  const ballMetres = settings.yarn?.ballMetres ?? BALL_METRES;
  // The tiny subtraction keeps 11.000000000000002 from becoming 12.
  const metres = colorCounts(pattern, palette.length).map((count) => (count ? Math.max(1, Math.ceil(count * perCell - 1e-6)) : 0));
  const balls = metres.map((m) => Math.ceil(m / ballMetres));
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  return { stitch: settings.stitch, sample, size, ballMetres, metres, balls, total: sum(metres), totalBalls: sum(balls) };
}
