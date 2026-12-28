import { hexToRgb } from "./color";
import { colOrigin, colorCounts, rowOrigin } from "./reading";
import { physicalRatio, STITCHES } from "./stitches";
import type { Project } from "./types";
import { sizeLabel, yarnEstimate } from "./yarn";

/** One per yarn; without I, O, 0 and 1, which are easy to confuse on paper. */
export const SYMBOLS = [..."ABCDEFGHJKLMNPQRSTUVWXYZ23456789"];
export const symbolOf = (yarn: number) => SYMBOLS[yarn] ?? "?";

/** Black or white, whichever reads better on a color. */
export const inkOn = (hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "#000000" : "#ffffff";
};

export const stitchCount = (count: number) => `${count.toLocaleString("es")} ${count === 1 ? "punto" : "puntos"}`;

export function exportFileName(name: string, extension: string) {
  return `${name.normalize("NFC").replace(/[^\p{L}\p{N}-]+/gu, "_").replace(/^_+|_+$/g, "") || "patron"}.${extension}`;
}

/** What every exported chart needs to know about a compiled pattern. */
export function chartInfo(project: Project) {
  const { pattern, palette } = project;
  if (!pattern) throw new Error("El proyecto no tiene patrón");
  const { cols, rows, cells } = pattern;
  const settings = { ...project.settings, ...pattern.madeFor, cols, rows };
  const fromBottom = rowOrigin(settings.start) === "b", fromRight = colOrigin(settings.start) === "r";
  const counts = colorCounts(pattern, palette.length);
  const estimate = yarnEstimate(project);
  const used = counts.flatMap((count, c) => (count ? [c] : []));
  const total = counts.reduce((a, b) => a + b, 0), empty = cells.length - total;
  const heavy = (size: number, reversed: boolean) => (line: number) => line === 0 || line === size || (reversed ? size - line : line) % 10 === 0;
  return {
    cols, rows, cells, settings, ratio: physicalRatio(settings), fromBottom, fromRight, used, empty, estimate,
    /** The yarn of a cell, or -1 if it is empty. */
    yarnAt: (i: number) => { const c = cells[i] ?? -1; return palette[c] ? c : -1; },
    rowNumber: (r: number) => (fromBottom ? rows - r : r + 1),
    colNumber: (c: number) => (fromRight ? cols - c : c + 1),
    // Heavy lines follow the row and column numbers.
    heavyCol: heavy(cols, fromRight), heavyRow: heavy(rows, fromBottom),
    subtitle: `${STITCHES.find((s) => s.id === settings.stitch)?.label ?? "Crochet"} · ${cols} × ${rows} (columnas × filas) · ${stitchCount(total)} · ~${sizeLabel(estimate.size)}`,
    /** Stitches of a yarn, its share and its approximate metres, or the number of empty cells for -1. */
    amountOf: (yarn: number) => yarn < 0 ? stitchCount(empty)
      : `${stitchCount(counts[yarn] ?? 0)} · ${((counts[yarn] ?? 0) / total * 100).toLocaleString("es", { maximumFractionDigits: 1 })} % · ~${(estimate.metres[yarn] ?? 0).toLocaleString("es")} m`,
  };
}
