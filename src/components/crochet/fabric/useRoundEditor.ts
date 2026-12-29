import { useMemo, useState } from "react";
import * as edits from "@/lib/crochet/fabric/edit";
import type { Edit } from "@/lib/crochet/fabric/edit";
import { expand, type ExpandedRound } from "@/lib/crochet/fabric/expand";
import { STITCHES } from "@/lib/crochet/fabric/catalogue";
import { rewindProgress } from "@/lib/crochet/fabric/steps";
import type { Fabric, Round, StitchId } from "@/lib/crochet/fabric/types";
import { fabricWarnings, localText, type Warning } from "@/lib/crochet/fabric/warnings";
import type { Selection } from "./FabricCanvas";

export type Scope = "round" | "repeat" | "one";
/** La vuelta se recuerda por su id: su número cambia al agregar o eliminar otras. */
type Chosen = { id: string; position: number | null };
/** Un aviso vale mientras el diseño siga como quedó en `of`. */
type Notice = { text: string; undo: boolean; of: Fabric };

const loose = (n: number) => (n === 1 ? "1 cambio suelto" : `${n} cambios sueltos`);
const changeless = (r: Round) => Object.keys(r.changes).length === 0;
const sameDesign = (a: Fabric, b: Fabric) =>
  a.rounds === b.rounds &&
  a.name === b.name &&
  a.color === b.color &&
  a.gaugeCm === b.gaugeCm &&
  a.stitchHeight === b.stitchHeight;

/** Si hay aviso de ancho y sin los cambios sueltos la vuelta quedaría plana. */
function onlyLoose(f: Fabric, index: number, warnings: Warning[]): boolean {
  const round = f.rounds[index]!;
  if (!warnings.some((w) => w.kind === "width") || changeless(round)) return false;
  const rounds = f.rounds.slice(0, index + 1);
  rounds[index] = { ...round, changes: {} };
  return fabricWarnings({ ...f, rounds })[index]!.length === 0;
}

/** El cambio suelto que más empuja un aviso de ancho, si sin los cambios no habría aviso. */
function culprit(f: Fabric, index: number, warnings: Warning[]): number | null {
  const round = f.rounds[index]!;
  const width = warnings.find((w) => w.kind === "width");
  const changes = Object.entries(round.changes);
  if (!width || changes.length === 0 || warnings.some((w) => w.kind === "zone")) return null;
  const rounds = f.rounds.slice(0, index + 1);
  rounds[index] = { ...round, changes: {} };
  if (fabricWarnings({ ...f, rounds })[index]!.some((w) => w.kind === "width")) return null;
  const push = ([at, stitch]: [string, StitchId]) =>
    (STITCHES[stitch].width - STITCHES[round.motif[Number(at) % round.motif.length]!].width) *
    Math.sign(width.ratio);
  return Number(changes.reduce((a, b) => (push(b) > push(a) ? b : a))[0]);
}

/** La edición de las vueltas, sin pantalla: la elegida, lo que se le cambia y el aviso. */
export function useRoundEditor({
  fabric,
  design,
  undo,
  onNotice,
}: {
  fabric: Fabric;
  design(change: (f: Fabric) => Fabric): void;
  undo(): void;
  /** Se llama cada vez que sale un aviso nuevo. */
  onNotice?(): void;
}) {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [scope, setScope] = useState<Scope>("one");
  const [notice, setNotice] = useState<Notice | null>(null);

  const { shape, foundation, stitchHeight, rounds } = fabric;
  const { expanded, warnings } = useMemo<{
    expanded: ExpandedRound[];
    warnings: Warning[][];
  }>(() => {
    const e = expand(fabric);
    return { expanded: e, warnings: fabricWarnings(fabric, e) };
    // El nombre, el color y el progreso no cambian la forma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, foundation, stitchHeight, rounds]);

  const noun = shape === "circle" ? "vuelta" : "fila";

  // Lo elegido puede haber desaparecido con una edición o al deshacer.
  const index = chosen ? rounds.findIndex((r) => r.id === chosen.id) : -1;
  const round = rounds[index];
  const position =
    round && chosen?.position != null && chosen.position < round.motif.length * round.repeats
      ? chosen.position
      : null;
  const selection = useMemo<Selection | null>(
    () => (position === null ? null : { round: index, position }),
    [index, position],
  );
  /** Sin un punto elegido solo se puede cambiar toda la vuelta. */
  const reach: Scope = position === null ? "round" : scope;
  const shown = notice && sameDesign(notice.of, fabric) ? notice : null;

  const { flat, widest, restorable } = useMemo(() => {
    if (index < 0) return { flat: null, widest: null, restorable: false };
    return {
      flat: edits.flatten(fabric, index),
      widest: culprit(fabric, index, warnings[index]!),
      restorable: onlyLoose(fabric, index, warnings[index]!),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, warnings]);
  /** Si «Dejar plana» cambiaría algo y no basta con volver a los puntos originales. */
  const flattenable =
    !restorable && !!flat?.ok && flat.fabric !== fabric && flat.fabric.rounds !== fabric.rounds;

  function tell(next: Notice) {
    setNotice(next);
    onNotice?.();
  }

  /** Un número fuera de la lista deja sin elegir. */
  function choose(at: number, stitch?: number) {
    const id = rounds[at]?.id;
    if (id === undefined) return setChosen(null);
    setChosen({ id, position: stitch ?? null });
    // El mismo toque puede haber aplicado un número a medio escribir: ese aviso nuevo se queda.
    if (id !== chosen?.id) setNotice((now) => (now === notice ? null : now));
  }

  /** Lo que dice el aviso si `next` hace retroceder el avance a una vuelta que sigue ahí. */
  function rewound(next: Fabric): string {
    const from = fabric.progress;
    const to = rewindProgress(fabric, next);
    if (to.round >= next.rounds.length) return "";
    if (to.round === from.round && to.done === from.done) return "";
    return `El avance volvió al inicio de la ${noun} ${to.round + 1}`;
  }

  /** Aplica una edición. Con `ask`, pregunta antes de borrar cambios sueltos; si no, lo cuenta. */
  function apply(edit: Edit, { ask = false, done = "" } = {}): boolean {
    if (!edit.ok) {
      tell({ text: localText(shape, edit.reason), undo: false, of: fabric });
      return false;
    }
    if (edit.fabric === fabric) return false;
    const { erased } = edit;
    if (ask && erased > 0) {
      const verb = erased === 1 ? "Se borrará" : "Se borrarán";
      if (!window.confirm(`${verb} ${loose(erased)}. ¿Continuar?`)) return false;
    }
    const lost =
      !ask && erased > 0 ? `${erased === 1 ? "Se borró" : "Se borraron"} ${loose(erased)}` : "";
    const text = [done || lost, rewound(edit.fabric)].filter(Boolean).join(". ");
    design(() => edit.fabric);
    if (text) tell({ text, undo: true, of: edit.fabric });
    else setNotice(null);
    return true;
  }

  /** Agrega o duplica, y elige la vuelta nueva. */
  function insert(edit: Edit, at: number) {
    if (apply(edit) && edit.ok) setChosen({ id: edit.fabric.rounds[at]!.id, position: null });
  }

  return {
    shape,
    rounds,
    expanded,
    warnings,
    index,
    round,
    position,
    selection,
    scope: reach,
    setScope,
    choose,
    notice: shown && { text: shown.text, undo: shown.undo ? undo : undefined },
    dismiss: () => setNotice(null),
    restorable,
    flattenable,
    widest,
    setStitch: (stitch: StitchId) =>
      void apply(edits.changeStitch(fabric, index, position ?? 0, stitch, reach)),
    /** Sin `at`, vuelve al original el punto que causa el aviso. */
    restore(at = widest ?? warnings[index]?.find((w) => w.kind === "zone")?.position) {
      if (at !== undefined) apply(edits.restoreStitch(fabric, index, at));
    },
    setMotif: (motif: StitchId[]) => void apply(edits.setMotif(fabric, index, motif)),
    setRepeats: (n: number) => void apply(edits.setRepeats(fabric, index, n)),
    flatten: () => void apply(edits.flatten(fabric, index), { ask: true }),
    adjust() {
      const edit = edits.adjustFrom(fabric, index);
      if (edit.ok && edit.fabric === fabric)
        tell({ text: "No hay nada que se pueda ajustar", undo: false, of: fabric });
      else apply(edit, { ask: true });
    },
    addRound: () => insert(edits.addRound(fabric), rounds.length),
    duplicateRound: () => insert(edits.duplicateRound(fabric, index), index + 1),
    /** Elige la anterior; con `stay`, la elección no se mueve y vuelve si se deshace. */
    deleteRound({ stay = false } = {}) {
      const done = `Se eliminó la ${noun} ${index + 1}`;
      if (apply(edits.deleteRound(fabric, index), { done }) && !stay)
        setChosen({ id: rounds[index === 0 ? 1 : index - 1]!.id, position: null });
    },
  };
}

export type RoundEditor = ReturnType<typeof useRoundEditor>;
