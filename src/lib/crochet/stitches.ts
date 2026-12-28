import type { Settings, StitchId } from "./types";

export interface StitchPreset { id: StitchId; label: string; ratio: number; note: string }

/** ratio = cell height / cell width */
export const STITCHES: StitchPreset[] = [
  { id: "sc", label: "Punto Bajo (1:1.15)", ratio: 1.15, note: "Celdas ligeramente más altas que anchas." },
  { id: "hdc", label: "Punto Medio Alto (1:1.5)", ratio: 1.5, note: "Cada fila es 1.5 veces el ancho del punto." },
  { id: "dc", label: "Punto Alto (1:2)", ratio: 2, note: "Filas altas: la imagen se comprime verticalmente." },
  { id: "c2c", label: "C2C diagonal (1:1)", ratio: 1, note: "Bloques cuadrados tejidos en diagonal." },
  { id: "filet", label: "Filet Crochet (2×1)", ratio: 1, note: "Cada celda = 1 malla (2 cadenas + 1 punto alto)." },
  { id: "mosaic", label: "Mosaic Crochet (2 pasadas)", ratio: 1, note: "Cada fila visual se teje en 2 pasadas." },
  { id: "custom", label: "Calibre personalizado", ratio: 1, note: "Define puntos y filas en 10×10 cm." },
];

export const CELL_W = 10;

export function cellRatio(s: Settings): number {
  if (s.stitch === "custom") {
    const st = Math.max(1, s.gaugeStitches), rw = Math.max(1, s.gaugeRows);
    return st / rw; // (10/rw) / (10/st)
  }
  return STITCHES.find((p) => p.id === s.stitch)?.ratio ?? 1;
}

export function worldSize(s: Settings) {
  const ch = CELL_W * cellRatio(s);
  return { cellW: CELL_W, cellH: ch, width: s.cols * CELL_W, height: s.rows * ch };
}

/** Number of physical passes per visual row. */
export function passesPerRow(s: Settings) {
  return s.stitch === "mosaic" ? 2 : 1;
}

/** Expand visual units into physical passes / stitches without changing the final aspect. */
export function physicalDimensions(s: Settings) {
  return {cols:s.cols*(s.stitch==='filet'?2:1), rows:s.rows*(s.stitch==='mosaic'?2:1)};
}
export function physicalRatio(s: Settings) {
  return cellRatio(s)*(s.stitch==='filet'?2:1)/(s.stitch==='mosaic'?2:1);
}
