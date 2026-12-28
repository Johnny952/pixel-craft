import { STITCHES } from "./catalogue";
import type { ExpandedRound } from "./expand";
import type { Fabric } from "./types";

// Unidad: el ancho de un punto bajo. El eje y va hacia abajo.
export type StitchBox = {
  round: number;
  position: number;
  foot: [number, number];
  head: [number, number];
  width: number; // lo que ocupa arriba, ya repartido en su vuelta
};

export type Layout = {
  width: number;
  height: number;
  boxes: StitchBox[];
  /** Distancia desde el centro del círculo o, en un rectángulo, desde la cadena base. */
  bands: { inner: number; outer: number }[];
};

const HOLE = 0.12; // solo se dibuja: no cuenta en las medidas
const MARGIN = 0.9; // para lo que sobresale: el hilo y los bucles del picot

/** Solo los círculos dejan un agujero: con eso basta para distinguirlos. */
export const isRound = (l: Layout) => (l.bands[0]?.inner ?? 0) > 0;

/**
 * Lugar en el tejido: `along` crece hacia la izquierda desde arriba (ángulo en los círculos,
 * distancia en los rectángulos) y `away` crece hacia la última vuelta.
 */
export function toPoint(l: Layout, along: number, away: number): [number, number] {
  if (!isRound(l)) return [l.width - along, l.height - MARGIN - away];
  return [l.width / 2 - away * Math.sin(along), l.height / 2 - away * Math.cos(along)];
}

export function toPlace(l: Layout, x: number, y: number): { along: number; away: number } {
  if (!isRound(l)) return { along: l.width - x, away: l.height - MARGIN - y };
  const [dx, dy] = [l.width / 2 - x, l.height / 2 - y];
  const angle = Math.atan2(dx, dy);
  return { along: angle < 0 ? angle + 2 * Math.PI : angle, away: Math.hypot(dx, dy) };
}

/** Los pies de las cadenas, que no se clavan, se reparten entre los de sus vecinos. */
function fillLoose(feet: (number | null)[], heads: number[], closed: boolean): number[] {
  const known = feet.flatMap((foot, i) => (foot === null ? [] : [i]));
  if (known.length === 0) return heads; // solo pasa si todos los cambios dejaron cadenas
  const first = known[0]!;
  const last = known[known.length - 1]!;
  // Más allá de los extremos: la misma vuelta cerrada, o las orillas de la fila.
  const before = closed ? { head: heads[last]! - 1, foot: feet[last]! - 1 } : { head: 0, foot: 0 };
  const after = closed ? { head: heads[first]! + 1, foot: feet[first]! + 1 } : { head: 1, foot: 1 };
  let a = before;
  let next = 0; // índice en `known` del siguiente que se clava
  return feet.map((foot, i) => {
    if (foot !== null) {
      a = { head: heads[i]!, foot };
      next++;
      return foot;
    }
    const at = known[next];
    const b = at === undefined ? after : { head: heads[at]!, foot: feet[at]! };
    return a.foot + ((b.foot - a.foot) * (heads[i]! - a.head)) / (b.head - a.head);
  });
}

export function layoutFabric(f: Fabric, e: ExpandedRound[]): Layout {
  const closed = f.shape === "circle";
  let reach = closed ? HOLE : 0;
  const bands = e.map(({ height }) => {
    const inner = reach;
    reach += height;
    return { inner, outer: reach };
  });
  const l: Layout = {
    width: 2 * MARGIN + (closed ? 2 * reach : f.foundation),
    height: 2 * MARGIN + (closed ? 2 * reach : reach),
    boxes: [],
    bands,
  };

  // Lugares como fracción de la vuelta, en el orden en que se teje. Las filas alternan.
  const turned = (round: number) => !closed && round % 2 === 1;
  const point = (round: number, part: number, away: number) => {
    if (closed) return toPoint(l, part * 2 * Math.PI, away);
    return toPoint(l, MARGIN + (turned(round) ? 1 - part : part) * f.foundation, away);
  };

  let below: number[] = []; // centro de cada lugar que dejó la vuelta anterior
  for (const [round, { stitches, width }] of e.entries()) {
    const { inner, outer } = bands[round]!;
    const heads: number[] = [];
    const leaves: number[] = [];
    let used = 0;
    for (const { stitch } of stitches) {
      const own = STITCHES[stitch];
      heads.push((used + own.width / 2) / width);
      const n = own.leaves.length;
      for (let k = 0; k < n; k++) leaves.push((used + ((k + 0.5) / n) * own.width) / width);
      used += own.width;
    }
    const feet = stitches.map(({ base, place }, position) => {
      if (base === "none") return null;
      if (base === "ring" || place === null) return heads[position]!;
      // La cadena base corre de izquierda a derecha y la fila 0, al revés.
      if (base === "foundation") return 1 - (place + 0.5) / f.foundation;
      return closed ? below[place]! : 1 - below[place]!;
    });
    const span = closed ? 2 * Math.PI * outer : f.foundation;
    for (const [position, foot] of fillLoose(feet, heads, closed).entries()) {
      l.boxes.push({
        round,
        position,
        foot: point(round, foot, inner),
        head: point(round, heads[position]!, outer),
        width: (STITCHES[stitches[position]!.stitch].width / width) * span,
      });
    }
    below = leaves;
  }
  return l;
}

/** Distancia al cuadrado desde un lugar hasta la línea del pie a la cabeza. */
function distance({ foot, head }: StitchBox, x: number, y: number): number {
  const [dx, dy] = [head[0] - foot[0], head[1] - foot[1]];
  const along = ((x - foot[0]) * dx + (y - foot[1]) * dy) / (dx * dx + dy * dy);
  const t = Math.min(1, Math.max(0, along));
  return (x - foot[0] - t * dx) ** 2 + (y - foot[1] - t * dy) ** 2;
}

export function stitchAt(
  l: Layout,
  x: number,
  y: number,
): { round: number; position: number } | null {
  const { along, away } = toPlace(l, x, y);
  if (!isRound(l) && (along < MARGIN || along > l.width - MARGIN)) return null;
  const round = l.bands.findIndex(({ inner, outer }) => away >= inner && away <= outer);
  let best: StitchBox | null = null;
  let least = Infinity;
  for (const box of l.boxes) {
    if (box.round !== round) continue;
    const off = distance(box, x, y);
    if (off < least) [best, least] = [box, off];
  }
  return best && { round: best.round, position: best.position };
}

export function finishedSize(f: Fabric, e: ExpandedRound[]): string {
  const cm = (units: number) => Math.max(1, Math.round(units * f.gaugeCm));
  const height = e.reduce((sum, round) => sum + round.height, 0);
  return f.shape === "circle"
    ? `≈ ${cm(2 * height)} cm de diámetro`
    : `≈ ${cm(f.foundation)} × ${cm(height)} cm`;
}
