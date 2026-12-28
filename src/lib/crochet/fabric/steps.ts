import { STITCHES } from "./catalogue";
import type { ExpandedRound, Placed } from "./expand";
import type { Fabric, FabricProgress, Round, StepMode, StitchId } from "./types";

export type Atom = {
  kind: "start" | "climb" | "work" | "join" | "turn";
  positions: number[];
  text: string;
};
/** Átomos [from, to) de una vuelta. */
export type Step = { round: number; from: number; to: number; positions: number[]; text: string };

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const chains = (n: number) => counted(n, "cadena", "cadenas");
const named = (n: number, id: StitchId) => counted(n, STITCHES[id].name, STITCHES[id].plural);

/** «alto + 2 cadenas». */
export function motifText(motif: StitchId[]): string {
  const runs: { id: StitchId; n: number }[] = [];
  for (const id of motif) {
    const last = runs.at(-1);
    if (last?.id === id) last.n++;
    else runs.push({ id, n: 1 });
  }
  return runs.map(({ id, n }) => (n === 1 ? STITCHES[id].name : named(n, id))).join(" + ");
}

/** En altos y altos dobles simples, las cadenas para subir reemplazan al punto. */
const replacedByChains = (id: StitchId) => id === "alto" || id === "doble";

/** Posición del primer punto que se clava: una vuelta válida siempre tiene uno. */
const firstAnchored = ({ stitches }: ExpandedRound) =>
  stitches.findIndex((s) => STITCHES[s.stitch].anchored);

/** El primer punto de una vuelta cuando las cadenas de subir no lo reemplazan. */
type Start = { position: number; isCircle: boolean; skipped: number };

/**
 * Dónde empieza una vuelta tejida sobre los puntos de otra. null: ya lo dicen la subida, el arco
 * o los puntos que salta una fila.
 */
function roundStart(f: Fabric, e: ExpandedRound[], round: number): Start | null {
  const below = e[round - 1];
  if (!below) return null;
  const position = firstAnchored(e[round]!);
  const { stitch, base, place, skipped } = e[round]!.stitches[position]!;
  if (base !== "stitch" || replacedByChains(stitch)) return null;
  if (f.shape === "rectangle") {
    return skipped > 0 ? null : { position, isCircle: false, skipped };
  }
  // Se cierra en el primer punto que se clava: las cadenas de antes quedan al final.
  const closing = firstAnchored(below);
  const join = below.leaves.findIndex((leaf) => leaf.position === closing);
  return { position, isCircle: true, skipped: place! - join };
}

/**
 * Qué tejer y dónde: `n` puntos como `first`, todos en su base o uno en cada punto. `start`:
 * `first` es el primero de la vuelta.
 */
function workText(first: Placed, n: number, spread: boolean, start: Start | null = null): string {
  const { stitch, base, sameBase } = first;
  const skipped = start ? start.skipped : first.skipped;
  const name = n === 1 ? STITCHES[stitch].name : named(n, stitch);
  if (base === "none") return name;
  if (base === "ring") return `${name} en el anillo`;
  const skip = skipped > 0 ? `salta ${skipped}${start ? " contando el del cierre" : ""}; ` : "";
  if (spread) {
    const each = `${skip}${name}, ${stitch === "pina" ? "una" : "uno"} en cada punto`;
    if (!start || skip) return each;
    return `${each}, empezando en el ${start.isCircle ? "mismo del cierre" : "primero"}`;
  }
  if (base === "arc") return `${skip}${name} en el ${sameBase ? "mismo arco" : "arco"}`;
  if (sameBase) return `${skip}${name} en el mismo punto`;
  if (start && !skip) {
    return `${name} en el ${start.isCircle ? "mismo punto del cierre" : "primer punto"}`;
  }
  return `${skip}${name} en el siguiente${skip ? "" : " punto"}`;
}

/** La subida de una vuelta: `leading` cadenas del motivo y el primer punto que se clava. */
function climbAtom(first: Placed, at: number, leading: number[]): Atom | null {
  const { startChains, name } = STITCHES[first.stitch];
  const total = startChains + leading.length;
  if (total === 0) return null;
  const text = `${chains(total)} para subir`;
  if (!replacedByChains(first.stitch)) return { kind: "climb", positions: leading, text };
  const also = leading.length ? ` y ${chains(leading.length)}` : "";
  // Dentro de un arco no hay puntos que contar: se nombra el arco, se salten lugares o no.
  const place =
    first.base === "arc" ? "arco" : first.skipped ? `${first.skipped + 1}.º punto` : null;
  const reach = place ? `punto raso hasta el ${place}; ` : "";
  return {
    kind: "climb",
    positions: [...leading, at],
    text: `${reach}${text} (cuentan como el primer ${name}${also})`,
  };
}

/** Todo lo que se hace en una vuelta, de un punto o paso propio a la vez. */
export function roundAtoms(f: Fabric, e: ExpandedRound[], round: number): Atom[] {
  const { stitches, leftover } = e[round]!;
  const isCircle = f.shape === "circle";
  const at = firstAnchored(e[round]!);
  const first = stitches[at]!;
  const leading = Array.from({ length: at }, (_, i) => i);
  const atoms: Atom[] = [];

  if (round === 0) {
    const text = isCircle ? "Haz un anillo mágico" : `Teje ${chains(f.foundation)}`;
    atoms.push({ kind: "start", positions: [], text });
  }
  // En un círculo las cadenas iniciales se tejen al final; en una fila se suman a la subida.
  const climb = climbAtom(first, at, isCircle ? [] : leading);
  if (climb) atoms.push(climb);
  const replaced = replacedByChains(first.stitch);
  const start = roundStart(f, e, round);

  const work = stitches.map((_, i) => i).slice(replaced ? at + 1 : at);
  for (const position of isCircle ? [...work, ...leading] : work) {
    const text = workText(stitches[position]!, 1, false, position === at ? start : null);
    atoms.push({ kind: "work", positions: [position], text });
  }

  const skip = (text: string) =>
    leftover > 0 ? `Salta ${leftover}; ${text[0]!.toLowerCase()}${text.slice(1)}` : text;
  if (isCircle) {
    const where = replaced
      ? `la ${STITCHES[first.stitch].startChains}.ª cadena de subir`
      : "el primer punto";
    atoms.push({ kind: "join", positions: [], text: skip(`Cierra con punto raso en ${where}`) });
  } else if (round < e.length - 1) {
    atoms.push({ kind: "turn", positions: [], text: skip("Gira la labor") });
  }
  return atoms;
}

/** Une los puntos iguales seguidos: en la misma base, o uno en cada punto. */
function groups(atoms: Atom[], stitches: Placed[], round: number, start: Start | null): Step[] {
  const placed = (i: number) => {
    const atom = atoms[i];
    return atom?.kind === "work" ? stitches[atom.positions[0]!] : undefined;
  };
  const steps: Step[] = [];
  let from = 0;
  while (from < atoms.length) {
    const first = placed(from);
    const opens = atoms[from]!.positions[0] === start?.position;
    let to = from + 1;
    let spread = false;
    if (first) {
      const like = (i: number) => {
        const next = placed(i);
        return next?.stitch === first.stitch && next.base === first.base ? next : undefined;
      };
      const together = (i: number) => {
        const next = like(i);
        if (!next || next.skipped > 0) return false;
        return next.base === "none" || next.base === "ring" || next.sameBase;
      };
      // Uno en cada punto: ni el primero ni los demás comparten base con otro igual.
      const alone = (i: number) => {
        const next = like(i);
        return !!next && next.skipped === 0 && !next.sameBase && !like(i + 1)?.sameBase;
      };
      while (together(to)) to++;
      const onStitches = first.base === "stitch" || first.base === "foundation";
      if (to === from + 1 && onStitches && !first.sameBase) {
        while (alone(to)) to++;
        spread = to > from + 1;
      }
    }
    steps.push({
      round,
      from,
      to,
      positions: atoms.slice(from, to).flatMap((a) => a.positions),
      text: first ? workText(first, to - from, spread, opens ? start : null) : atoms[from]!.text,
    });
    from = to;
  }
  return steps;
}

/** «Vuelta 6: 22 × (alto, 2 cadenas)». */
function roundText(shape: Fabric["shape"], round: number, { motif, repeats, changes }: Round) {
  const runs: [StitchId, number][] = [];
  for (const id of motif) {
    const run = runs[runs.length - 1];
    if (run?.[0] === id) run[1]++;
    else runs.push([id, 1]);
  }
  const [only] = runs;
  const body =
    runs.length === 1
      ? named(only![1] * repeats, only![0])
      : `${repeats} × (${runs.map(([id, n]) => (n === 1 ? STITCHES[id].name : named(n, id))).join(", ")})`;
  const changed = Object.keys(changes).length;
  const note = changed ? ` · ${counted(changed, "punto cambiado", "puntos cambiados")}` : "";
  return `${shape === "circle" ? "Vuelta" : "Fila"} ${round + 1}: ${body}${note}`;
}

/** Los pasos de una vuelta según el modo, y el que contiene `done`. */
function locate(f: Fabric, e: ExpandedRound[], round: number, done: number, mode: StepMode) {
  const atoms = roundAtoms(f, e, round);
  let steps: Step[];
  if (mode === "group") steps = groups(atoms, e[round]!.stitches, round, roundStart(f, e, round));
  else if (mode === "round") {
    const positions = atoms.flatMap((a) => a.positions);
    const text = roundText(f.shape, round, f.rounds[round]!);
    steps = [{ round, from: 0, to: atoms.length, positions, text }];
  } else {
    steps = atoms.map(({ positions, text }, i) => ({
      round,
      from: i,
      to: i + 1,
      positions,
      text,
    }));
  }
  // Un archivo cargado puede traer un avance mayor que la vuelta: queda en el último paso.
  const found = steps.findIndex((s) => done < s.to);
  const index = found < 0 ? steps.length - 1 : found;
  return { steps, index, step: steps[index]! };
}

/** null: terminado. */
export function currentStep(f: Fabric, e: ExpandedRound[]): Step | null {
  const { mode, round, done } = f.progress;
  return round < e.length ? locate(f, e, round, done, mode).step : null;
}

export function moveStep(f: Fabric, e: ExpandedRound[], direction: 1 | -1): FabricProgress {
  const { mode, round, done } = f.progress;
  const finished = { mode, round: e.length, done: 0 };
  if (round < e.length) {
    const { steps, index } = locate(f, e, round, done, mode);
    const next = steps[index + direction];
    if (next) return { mode, round, done: next.from };
  }
  if (direction === 1) {
    return round + 1 < e.length ? { mode, round: round + 1, done: 0 } : finished;
  }
  const previous = Math.min(round, e.length) - 1;
  if (previous < 0) return { mode, round: 0, done: 0 };
  const { steps } = locate(f, e, previous, 0, mode);
  return { mode, round: previous, done: steps[steps.length - 1]!.from };
}

/** Cambia el modo y deja el avance al inicio del paso que contiene `done`. */
export function setMode(f: Fabric, e: ExpandedRound[], mode: StepMode): FabricProgress {
  const { round, done } = f.progress;
  if (round >= e.length) return { mode, round: e.length, done: 0 };
  return { mode, round, done: locate(f, e, round, done, mode).step.from };
}

/** Lo que define los puntos de una vuelta, sin depender del orden de las claves. */
const signature = (r: Round | undefined) =>
  r && JSON.stringify([r.motif, r.repeats, Object.entries(r.changes).sort()]);

/**
 * El avance de `before` llevado a `after`: vuelve al inicio de la primera vuelta modificada si
 * ya estaba tejida.
 */
export function rewindProgress(before: Fabric, after: Fabric): FabricProgress {
  const { mode, round, done } = before.progress;
  const newBase =
    before.shape !== after.shape ||
    (after.shape === "rectangle" && before.foundation !== after.foundation);
  if (newBase) return { mode, round: 0, done: 0 };
  const length = Math.max(before.rounds.length, after.rounds.length);
  let from = 0;
  while (from < length && signature(before.rounds[from]) === signature(after.rounds[from])) from++;
  const worked = from < length && (round > from || (round === from && done > 0));
  return worked ? { mode, round: from, done: 0 } : before.progress;
}
