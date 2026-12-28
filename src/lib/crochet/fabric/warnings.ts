import { STITCHES } from "./catalogue";
import { expand, type ExpandedRound } from "./expand";
import { FLAT, MIN_SHARED, STRONG, ZONE_MIN_STITCHES, ZONE_NEIGHBOURS } from "./limits";
import type { Fabric, StitchId } from "./types";

type Level = "mild" | "strong";

/** `ratio` > 0: sobra ancho; < 0: falta. */
export type Warning =
  | { kind: "width"; level: Level; ratio: number }
  | { kind: "zone"; level: Level; ratio: number; position: number }
  | { kind: "repeats"; repeats: number; available: number };

const EPSILON = 1e-9;

const isFlat = (ratio: number) => Math.abs(ratio) <= FLAT + EPSILON;

function levelOf(ratio: number): Level | null {
  if (isFlat(ratio)) return null;
  return Math.abs(ratio) <= STRONG + EPSILON ? "mild" : "strong";
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Si los aumentos o saltos de `repeats` repeticiones quedan parejos sobre `available` puntos. */
const fits = (repeats: number, available: number) =>
  gcd(repeats, available) >= Math.min(MIN_SHARED, repeats);

/** Ancho que deja plana la vuelta `round`: su circunferencia o la cadena base. */
function flatWidth(f: Fabric, e: ExpandedRound[], round: number): number {
  if (f.shape === "rectangle") return f.foundation;
  return 2 * Math.PI * e.slice(0, round + 1).reduce((radius, r) => radius + r.height, 0);
}

export function widthRatio(f: Fabric, e: ExpandedRound[], round: number): number {
  return e[round]!.width / flatWidth(f, e, round) - 1;
}

/** Ancho alrededor de `position`, con los cambios sueltos frente a sin ellos. */
function zoneRatio(f: Fabric, e: ExpandedRound[], round: number, position: number): number {
  const { motif } = f.rounds[round]!;
  const { stitches } = e[round]!;
  const size = stitches.length;
  let changed = 0;
  let original = 0;
  for (let i = position - ZONE_NEIGHBOURS; i <= position + ZONE_NEIGHBOURS; i++) {
    // Un círculo da la vuelta; una fila termina en la orilla.
    if (f.shape === "rectangle" && (i < 0 || i >= size)) continue;
    const at = (i + size) % size;
    changed += STITCHES[stitches[at]!.stitch].width;
    original += STITCHES[motif[at % motif.length]!].width;
  }
  return changed / original - 1;
}

function roundWarnings(f: Fabric, e: ExpandedRound[], round: number): Warning[] {
  const warnings: Warning[] = [];
  const { repeats } = f.rounds[round]!;
  const { stitches, available } = e[round]!;

  const ratio = widthRatio(f, e, round);
  const level = levelOf(ratio);
  if (level) warnings.push({ kind: "width", level, ratio });

  if (stitches.length > ZONE_MIN_STITCHES) {
    for (const [position, stitch] of stitches.entries()) {
      if (!stitch.changed) continue;
      const ratio = zoneRatio(f, e, round, position);
      const level = levelOf(ratio);
      if (level) warnings.push({ kind: "zone", level, ratio, position });
    }
  }

  if (round > 0 && !fits(repeats, available)) {
    warnings.push({ kind: "repeats", repeats, available });
  }
  return warnings;
}

/** Los avisos de cada vuelta. Son estimaciones y ninguno bloquea. */
export function fabricWarnings(f: Fabric, e: ExpandedRound[] = expand(f)): Warning[][] {
  return e.map((_, round) => roundWarnings(f, e, round));
}

export function warningText(w: Warning): string {
  if (w.kind === "repeats") {
    return `Las ${w.repeats} repeticiones no calzan parejo con los ${w.available} puntos de la vuelta anterior`;
  }
  const percent = Math.round(Math.abs(w.ratio) * 100);
  const effect = w.ratio > 0 ? `se ondula: sobra ${percent} %` : `se ahueca: falta ${percent} %`;
  return w.kind === "zone"
    ? `En esta zona ${effect}`
    : effect.charAt(0).toUpperCase() + effect.slice(1);
}

/** Repeticiones para `motif` en `round`, según las vueltas anteriores. */
export function suggestRepeats(f: Fabric, round: number, motif: StitchId[]): number {
  // Una sola repetición basta: el ancho crece en proporción y el alto no cambia.
  const rounds = [...f.rounds.slice(0, round), { id: "", motif, repeats: 1, changes: {} }];
  const e = expand({ ...f, rounds });
  const { width, available } = e[round]!;
  const target = flatWidth(f, e, round);

  const options: { repeats: number; off: number }[] = [];
  for (let repeats = 1, ratio = 0; ratio <= FLAT + EPSILON; repeats++) {
    ratio = (repeats * width) / target - 1;
    options.push({ repeats, off: Math.abs(ratio) });
  }

  const flat = options.filter((o) => isFlat(o.off));
  const fitting = flat.filter((o) => round === 0 || fits(o.repeats, available));
  const candidates = fitting.length > 0 ? fitting : flat.length > 0 ? flat : options;
  // Las opciones van de menor a mayor, así que un empate se queda con la menor.
  return candidates.reduce((best, o) => (o.off < best.off - EPSILON ? o : best)).repeats;
}

/** En un rectángulo lo que se teje son filas, no vueltas. */
export function localText(shape: Fabric["shape"], text: string): string {
  return shape === "circle" ? text : text.replace(/vuelta/g, "fila").replace(/Vuelta/g, "Fila");
}
