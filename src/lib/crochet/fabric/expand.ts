import { STITCHES } from "./catalogue";
import type { Fabric, Round, StitchId } from "./types";

export type Placed = {
  stitch: StitchId;
  changed: boolean;
  /** Lugar en la vuelta anterior, en el orden en que ESA se tejió. null: cadena o anillo. */
  place: number | null;
  base: "none" | "ring" | "foundation" | "stitch" | "arc";
  sameBase: boolean; // mismo punto o mismo arco que el anterior que se clava: aumento
  skipped: number; // puntos saltados antes de este
};

export type ExpandedRound = {
  stitches: Placed[];
  width: number; // en puntos bajos, con los cambios sueltos
  height: number; // en anchos de punto bajo, sin ellos
  available: number; // lugares que ofrece la vuelta anterior
  /** Lo que recibe la vuelta siguiente; `position` es el punto de esta vuelta que lo deja. */
  leaves: { stitch: StitchId; position: number }[];
  leftover: number; // puntos sin usar al final
};

/**
 * Lo que ofrece la vuelta anterior, en el orden propio de la que se teje sobre ella:
 * por cada lugar, el arco al que pertenece, o null si es un punto.
 */
type Below = (number | null)[];

/** Las cadenas vecinas forman un arco; en un círculo, también las que se juntan al cerrar. */
function arcsOf(leaves: ExpandedRound["leaves"], closed: boolean): Below {
  const arcs: Below = [];
  for (const [i, leaf] of leaves.entries()) {
    arcs.push(leaf.stitch === "cadena" ? (arcs[i - 1] ?? i) : null);
  }
  const first = arcs[0] ?? null;
  const last = arcs[arcs.length - 1] ?? null;
  if (!closed || first === null || last === null) return arcs;
  return arcs.map((arc) => (arc === last ? first : arc));
}

/**
 * Lugar de cada posición en el orden propio de la vuelta. Se reparte con el motivo, sin cambios
 * sueltos; una cadena cambiada por otro punto toma el punto medio entre sus vecinos.
 */
function ownPlaces(motif: StitchId[], size: number, closed: boolean) {
  const anchored = motif.flatMap((id, position) => (STITCHES[id].anchored ? [position] : []));
  const own = new Map(
    anchored.map((position, k) => [position, Math.floor(((k + 0.5) * size) / anchored.length)]),
  );
  // El motivo siempre tiene al menos un punto que se clava.
  const first = own.get(anchored[0]!)!;
  const last = own.get(anchored[anchored.length - 1]!)!;
  // Lugar del vecino que se clava a cada lado de cada posición.
  const before: (number | undefined)[] = [];
  const after: (number | undefined)[] = [];
  for (let i = 0; i < motif.length; i++) before[i] = own.get(i) ?? before[i - 1];
  for (let i = motif.length - 1; i >= 0; i--) after[i] = own.get(i) ?? after[i + 1];

  return (position: number): number => {
    const direct = own.get(position);
    if (direct !== undefined) return direct;
    // Sin vecino a un lado, un círculo da la vuelta y una fila usa el del otro lado.
    const a = before[position] ?? (closed ? last - size : after[position]!);
    const b = after[position] ?? (closed ? first + size : before[position]!);
    return Math.min(size - 1, Math.max(0, Math.floor((a + b) / 2)));
  };
}

/** Lugares de [from, to) que se saltan: los que no son de los arcos en que sí se teje. */
function countSkipped(below: Below, from: number, to: number, used: (number | null)[]): number {
  return below.slice(from, to).filter((arc) => arc === null || !used.includes(arc)).length;
}

function expandRound(
  round: Round,
  { shape, stitchHeight }: Fabric,
  base: "ring" | "foundation" | "round",
  below: Below,
): ExpandedRound {
  const motif = Array.from({ length: round.repeats }, () => round.motif).flat();
  const ownOf = ownPlaces(motif, below.length, shape === "circle");
  let previous = -1; // lugar propio del último punto clavado
  let previousArc: number | null = null;
  let firstArc: number | null | undefined; // arco del primer punto clavado

  const stitches = motif.map((original, position): Placed => {
    const change = round.changes[String(position)];
    const stitch = change ?? original;
    const changed = change !== undefined;
    const loose = { stitch, changed, place: null, sameBase: false, skipped: 0 };
    if (!STITCHES[stitch].anchored) return { ...loose, base: "none" };
    if (base === "ring") return { ...loose, base };

    const own = ownOf(position);
    const arc = below[own] ?? null;
    const placed: Placed = {
      stitch,
      changed,
      // En los rectángulos la labor se gira.
      place: shape === "rectangle" ? below.length - 1 - own : own,
      base: base === "foundation" ? base : arc === null ? "stitch" : "arc",
      sameBase: own === previous || (arc !== null && arc === previousArc),
      skipped: countSkipped(below, previous + 1, own, [arc, previousArc]),
    };
    previous = own;
    previousArc = arc;
    if (firstArc === undefined) firstArc = arc;
    return placed;
  });

  const tallest = Math.max(...round.motif.map((id) => STITCHES[id].height));
  // En un círculo, el arco del primer punto puede seguir al final de la vuelta: no sobra.
  const usedAtEnd = shape === "circle" ? [previousArc, firstArc ?? null] : [previousArc];
  return {
    stitches,
    width: stitches.reduce((sum, s) => sum + STITCHES[s.stitch].width, 0),
    height: (tallest * stitchHeight) / 100,
    available: below.length,
    leaves: stitches.flatMap((s, position) =>
      STITCHES[s.stitch].leaves.map((stitch) => ({ stitch, position })),
    ),
    leftover: countSkipped(below, previous + 1, below.length, usedAtEnd),
  };
}

/** Todos los puntos de un tejido ya validado, con el lugar donde se clava cada uno. */
export function expand(f: Fabric): ExpandedRound[] {
  const rounds: ExpandedRound[] = [];
  for (const round of f.rounds) {
    const previous = rounds[rounds.length - 1];
    if (!previous) {
      const rectangle = f.shape === "rectangle";
      const chains: Below = rectangle ? Array.from({ length: f.foundation }, () => null) : [];
      rounds.push(expandRound(round, f, rectangle ? "foundation" : "ring", chains));
      continue;
    }
    const arcs = arcsOf(previous.leaves, f.shape === "circle");
    if (f.shape === "rectangle") arcs.reverse();
    rounds.push(expandRound(round, f, "round", arcs));
  }
  return rounds;
}
