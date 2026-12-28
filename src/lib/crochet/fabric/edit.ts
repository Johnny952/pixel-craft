import { uid } from "../defaults";
import { MAX_MOTIF, MAX_ROUNDS, MAX_STITCHES } from "./limits";
import { hasAnchored } from "./schema";
import type { Fabric, Round, StitchId } from "./types";
import { fabricWarnings, suggestRepeats } from "./warnings";

/** `erased`: cambios sueltos que se pierden; la interfaz avisa o confirma con ese número. */
export type Edit = { ok: true; fabric: Fabric; erased: number } | { ok: false; reason: string };

const NO_HOLD = "La vuelta necesita al menos un punto que se teja en la anterior";

const DEFAULT_COLOR = "#b5563c";

/** El tapete de ejemplo de 11 vueltas: motivo y repeticiones. */
const DOILY_RECIPE: [StitchId[], number][] = [
  [["alto"], 12],
  [["alto", "cadena"], 12],
  [["alto"], 36],
  [["abanico"], 9],
  [["bajo"], 54],
  [["alto", "cadena", "cadena"], 22],
  [["pina", "cadena", "alto", "cadena"], 17],
  [["bajo"], 84],
  [["v"], 32],
  [["abanico"], 20],
  [["picot", "bajo", "bajo"], 36],
];

const newRound = (motif: StitchId[], repeats: number): Round => ({
  id: uid(),
  motif: [...motif],
  repeats,
  changes: {},
});

/** Por qué estas vueltas no caben en un tejido, o null si caben. */
function limitReason(rounds: Round[]): string | null {
  if (rounds.length < 1) return "El tejido necesita al menos una vuelta";
  if (rounds.length > MAX_ROUNDS) return "Un tejido puede tener hasta 60 vueltas";
  let total = 0;
  for (const { motif, repeats } of rounds) {
    if (motif.length < 1 || motif.length > MAX_MOTIF)
      return "El motivo puede tener de 1 a 24 puntos";
    if (!Number.isInteger(repeats) || repeats < 1) {
      return "La vuelta necesita al menos una repetición";
    }
    total += motif.length * repeats;
  }
  // Antes de recorrer los puntos: las repeticiones pedidas no tienen tope propio.
  if (total > MAX_STITCHES) return "Un tejido puede tener hasta 10.000 puntos";
  for (const { motif, repeats, changes } of rounds) {
    const stitches = Array.from({ length: repeats }, () => motif).flat();
    for (const [position, stitch] of Object.entries(changes)) stitches[Number(position)] = stitch;
    // El formato pide además que el motivo se sostenga sin los cambios.
    if (!hasAnchored(motif) || !hasAnchored(stitches)) return NO_HOLD;
  }
  return null;
}

/** Copia de `list` con `value` en `index`. */
const replaced = <T>(list: T[], index: number, value: T) =>
  list.map((item, i) => (i === index ? value : item));

const unchanged = (f: Fabric): Edit => ({ ok: true, fabric: f, erased: 0 });

/**
 * El tejido con `rounds`, si caben. `from` es la primera vuelta modificada: si ya se había
 * empezado a tejer, el avance vuelve a su inicio.
 */
function commit(f: Fabric, rounds: Round[], from: number, erased = 0): Edit {
  const reason = limitReason(rounds);
  if (reason) return { ok: false, reason };
  const { round, done } = f.progress;
  const worked = round > from || (round === from && done > 0);
  const progress = worked ? { ...f.progress, round: from, done: 0 } : f.progress;
  return { ok: true, fabric: { ...f, rounds, progress }, erased };
}

const changeCount = (r: Round) => Object.keys(r.changes).length;

/** Cambiar el motivo o las repeticiones borra los cambios sueltos: las posiciones ya son otras. */
function reshape(f: Fabric, round: number, motif: StitchId[], repeats: number): Edit {
  const old = f.rounds[round]!;
  const next = { ...old, motif: [...motif], repeats, changes: {} };
  return commit(f, replaced(f.rounds, round, next), round, changeCount(old));
}

/**
 * Vueltas planas de un mismo punto. Si las pedidas no caben en los límites, se queda con las
 * que caben; un punto que no se clava no puede empezar un tejido.
 */
export function newFabric(o: {
  shape: Fabric["shape"];
  stitch: StitchId;
  rounds: number;
  foundation: number;
}): Fabric {
  if (!hasAnchored([o.stitch])) throw new Error(NO_HOLD);
  const f: Fabric = {
    kind: "tejido",
    version: 1,
    name: "Mi nuevo tejido",
    shape: o.shape,
    color: DEFAULT_COLOR,
    gaugeCm: 0.5,
    stitchHeight: 100,
    foundation:
      o.shape === "rectangle"
        ? Math.min(MAX_STITCHES, Math.max(1, Math.round(o.foundation) || 1))
        : 0,
    rounds: [],
    progress: { mode: "group", round: 0, done: 0 },
  };
  // La primera vuelta siempre cabe: es plana sobre el anillo o sobre una base ya acotada.
  do {
    const repeats = suggestRepeats(f, f.rounds.length, [o.stitch]);
    const rounds = [...f.rounds, newRound([o.stitch], repeats)];
    if (limitReason(rounds)) break;
    f.rounds = rounds;
  } while (f.rounds.length < o.rounds);
  return f;
}

export function sampleDoily(): Fabric {
  return {
    ...newFabric({ shape: "circle", stitch: "alto", rounds: 1, foundation: 0 }),
    name: "Tapete de ejemplo",
    rounds: DOILY_RECIPE.map(([motif, repeats]) => newRound(motif, repeats)),
  };
}

export function setMotif(f: Fabric, round: number, motif: StitchId[]): Edit {
  const { motif: old, repeats } = f.rounds[round]!;
  const same = motif.length === old.length && motif.every((id, i) => id === old[i]);
  return same ? unchanged(f) : reshape(f, round, motif, repeats);
}

export function setRepeats(f: Fabric, round: number, repeats: number): Edit {
  const old = f.rounds[round]!;
  return repeats === old.repeats ? unchanged(f) : reshape(f, round, old.motif, repeats);
}

export function changeStitch(
  f: Fabric,
  round: number,
  position: number,
  stitch: StitchId,
  scope: "round" | "repeat" | "one",
): Edit {
  const old = f.rounds[round]!;
  const size = old.motif.length * old.repeats;
  if (position < 0 || position >= size) {
    return { ok: false, reason: "Ese punto no está en la vuelta" };
  }
  const slot = position % old.motif.length;

  if (scope === "repeat") {
    if (stitch !== old.motif[slot]) return setMotif(f, round, replaced(old.motif, slot, stitch));
    // El motivo ya lo tiene: solo sobran los cambios sueltos de ese lugar.
    const kept = Object.entries(old.changes).filter(([p]) => Number(p) % old.motif.length !== slot);
    const erased = changeCount(old) - kept.length;
    if (erased === 0) return unchanged(f);
    const next = { ...old, changes: Object.fromEntries(kept) };
    return commit(f, replaced(f.rounds, round, next), round, erased);
  }

  if (scope === "round") {
    const same = changeCount(old) === 0 && old.motif.every((id) => id === stitch);
    return same ? unchanged(f) : reshape(f, round, [stitch], size);
  }

  const original = old.motif[slot]!;
  if (stitch === (old.changes[String(position)] ?? original)) return unchanged(f);
  const changes = { ...old.changes, [String(position)]: stitch };
  if (stitch === original) delete changes[String(position)];
  return commit(f, replaced(f.rounds, round, { ...old, changes }), round);
}

export function restoreStitch(f: Fabric, round: number, position: number): Edit {
  const { motif } = f.rounds[round]!;
  return changeStitch(f, round, position, motif[position % motif.length]!, "one");
}

export function addRound(f: Fabric): Edit {
  const { motif } = f.rounds[f.rounds.length - 1]!;
  const repeats = suggestRepeats(f, f.rounds.length, motif);
  return commit(f, [...f.rounds, newRound(motif, repeats)], f.rounds.length);
}

export function duplicateRound(f: Fabric, round: number): Edit {
  const old = f.rounds[round]!;
  const copy = { ...old, id: uid(), motif: [...old.motif], changes: { ...old.changes } };
  return commit(
    f,
    [...f.rounds.slice(0, round + 1), copy, ...f.rounds.slice(round + 1)],
    round + 1,
  );
}

export function deleteRound(f: Fabric, round: number): Edit {
  const old = f.rounds[round]!;
  const result = commit(
    f,
    f.rounds.filter((_, i) => i !== round),
    round,
    changeCount(old),
  );
  if (result.ok && result.fabric.lineNotes?.[old.id]) {
    const { [old.id]: _, ...lineNotes } = result.fabric.lineNotes;
    result.fabric.lineNotes = lineNotes;
  }
  return result;
}

/**
 * «Dejar plana» en orden, de `from` a `to` sin incluirlo. Solo toca las vueltas con aviso de
 * ancho o de repeticiones; las de zona se arreglan volviendo al punto original.
 */
function adjust(f: Fabric, from: number, to: number): Edit {
  let rounds = f.rounds;
  let first: number | null = null;
  let erased = 0;
  for (let i = from; i < to; i++) {
    // Los avisos de una vuelta dependen solo de ella y de las anteriores.
    const sofar = { ...f, rounds: rounds.slice(0, i + 1) };
    if (!fabricWarnings(sofar)[i]!.some((w) => w.kind !== "zone")) continue;
    const old = rounds[i]!;
    const repeats = suggestRepeats(sofar, i, old.motif);
    if (repeats === old.repeats) continue;
    rounds = replaced(rounds, i, { ...old, repeats, changes: {} });
    erased += changeCount(old);
    first ??= i;
  }
  return first === null ? unchanged(f) : commit(f, rounds, first, erased);
}

export function flatten(f: Fabric, round: number): Edit {
  return adjust(f, round, round + 1);
}

export function adjustFrom(f: Fabric, round: number): Edit {
  return adjust(f, round, f.rounds.length);
}
