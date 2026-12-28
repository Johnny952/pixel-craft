import { chartInfo } from "./chart";
import type { Project } from "./types";

/** Safari on iPhone draws nothing on a canvas with more pixels than this. */
export const MAX_AREA = 16_777_216;
export const MAX_SIDE = 8192;
const MIN_WIDTH = 720, CHART = 1600, MIN_CELL = 14, MAX_CELL = 64, SYMBOL_CELL = 10, LINE_CELL = 6;

export interface AxisLabel { text: string; at: number }
export interface LegendItem { yarn: number; name: string; amount: string; x: number; y: number }
export interface PatternImage {
  width: number; height: number;
  /** Text size every other measure is based on, and the size of the row and column numbers. */
  unit: number; axis: number; margin: number;
  title: string; subtitle: string; note: string;
  /** Position of each grid line, in whole pixels so that no gap shows between stitches. */
  xs: number[]; ys: number[]; heavyCols: number[]; heavyRows: number[];
  thinLines: boolean; heavyWidth: number;
  symbols: boolean; symbolSize: number;
  rowLabels: AxisLabel[]; colLabels: AxisLabel[];
  legend: LegendItem[]; legendWidth: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const singleLine = (name: string, fallback: string) => name.trim().replace(/\s+/g, " ") || fallback;

function axisLabels(lines: number[], numberOf: (i: number) => number, cell: number, needed: number): AxisLabel[] {
  // Number 1 is always written, so it must not touch the next one either.
  const step = [1, 5, 10, 20, 50].find((s) => (s === 1 ? 1 : s - 1) * cell >= needed) ?? 100;
  return lines.slice(0, -1).flatMap((from, i) => {
    const number = numberOf(i);
    return number === 1 || number % step === 0 ? [{ text: String(number), at: (from + (lines[i + 1] ?? from)) / 2 }] : [];
  });
}

/** Lays out title, numbered chart and yarns in a single image that phones can also open. */
export function patternImage(project: Project): PatternImage {
  const info = chartInfo(project), { cols, rows } = info;
  const r = clamp(info.ratio, 0.25, 4), kw = r < 1 ? 1 / r : 1, kh = r < 1 ? 1 : r;
  const yarns = [...info.used, ...(info.empty ? [-1] : [])];

  const layout = (cell: number): PatternImage => {
    const cellW = cell * kw, cellH = cell * kh, gridW = Math.round(cols * cellW), gridH = Math.round(rows * cellH);
    // Follows the width, except in very long strips, where the text would dwarf the chart.
    const unit = Math.round(clamp(Math.min(Math.max(MIN_WIDTH, gridW), MIN_WIDTH + 3 * gridH) / 50, 16, 72));
    const axis = Math.max(12, Math.round(unit * 0.55)), margin = Math.round(unit * 1.5);
    const digits = (count: number) => String(count).length * axis * 0.62;
    const axisW = Math.ceil(digits(rows) + axis), axisH = Math.ceil(axis * 1.7);
    const inner = Math.max(MIN_WIDTH, gridW + 2 * axisW), width = inner + 2 * margin;
    const symbols = cell >= SYMBOL_CELL;
    const note = symbols ? "" : "El gráfico es demasiado grande para mostrar los símbolos aquí: están en el PDF.";

    const left = Math.round((width - gridW) / 2), top = Math.round(margin + unit * 4 + axisH), bottom = top + gridH + axisH;
    const xs = Array.from({ length: cols + 1 }, (_, i) => left + Math.round(i * cellW));
    const ys = Array.from({ length: rows + 1 }, (_, i) => top + Math.round(i * cellH));

    const across = Math.max(1, Math.floor(inner / (unit * 18))), columnW = inner / across, lineH = unit * 1.9;
    const legendTop = bottom + unit * (note ? 2.4 : 1);
    const legend = yarns.map((yarn, i) => ({
      yarn, name: yarn < 0 ? "Vacío" : singleLine(project.palette[yarn]?.name ?? "", `Hilo ${yarn + 1}`), amount: info.amountOf(yarn),
      x: Math.round(margin + (i % across) * columnW), y: Math.round(legendTop + Math.floor(i / across) * lineH),
    }));
    return {
      width, height: Math.ceil(legendTop + Math.ceil(yarns.length / across) * lineH + margin), unit, axis, margin,
      title: singleLine(project.name, "Patrón de crochet"), subtitle: info.subtitle, note, xs, ys,
      heavyCols: xs.flatMap((_, i) => (info.heavyCol(i) ? [i] : [])), heavyRows: ys.flatMap((_, i) => (info.heavyRow(i) ? [i] : [])),
      thinLines: cell >= LINE_CELL, heavyWidth: clamp(Math.round(cell / 8), 1, 3), symbols, symbolSize: cell * 0.62,
      rowLabels: axisLabels(ys, info.rowNumber, cellH, axis * 1.2), colLabels: axisLabels(xs, info.colNumber, cellW, digits(cols) + axis * 0.5),
      legend, legendWidth: Math.floor(columnW - (across > 1 ? unit : 0)),
    };
  };

  let cell = clamp(CHART / Math.max(cols * kw, rows * kh), MIN_CELL, MAX_CELL), image = layout(cell);
  while (Math.max(image.width, image.height) > MAX_SIDE || image.width * image.height > MAX_AREA) image = layout((cell *= 0.97));
  return image;
}
