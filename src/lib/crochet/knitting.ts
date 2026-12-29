import type { ExpandedRound } from "./fabric/expand";
import { currentStep, roundAtoms, type Atom } from "./fabric/steps";
import type { Fabric } from "./fabric/types";
import { localText, warningText, type Warning } from "./fabric/warnings";
import { lineKey } from "./line-notes";
import { buildLines, currentBlock, lineDirection, lineIndexAt, runs } from "./reading";
import type { LineNote, Project } from "./types";

export type KnittingToken =
  { kind: "text"; text: string } | { kind: "color"; hex: string; name: string; count: number };

/** Lo que se muestra del paso actual, igual en los dos modos. */
export type KnittingView = {
  label: string;
  instruction: KnittingToken[];
  before?: string;
  after?: string;
  notice?: { kind: "note" | "warning"; text: string };
  percent: number;
  finished: boolean;
};

/** Hacia abajo: 100 solo cuando ya no queda ningún punto. */
export function knittingPercent(done: number, total: number): number {
  return total > 0 ? Math.floor((done * 100) / total) : 0;
}

const noteNotice = (note: LineNote): NonNullable<KnittingView["notice"]> => ({
  kind: "note",
  text: note.text ?? "Marcada",
});

/** Necesita `project.pattern`. */
export const projectStarted = (p: Project) => !!p.pattern && p.progress.position > 0;

export function imageKnitting(project: Project): KnittingView {
  const pattern = project.pattern!;
  const { progress, palette } = project;
  const settings = { ...project.settings, cols: pattern.cols, rows: pattern.rows };
  const L = buildLines(settings, progress.mode);
  const total = L.order.length;
  const position = Math.min(total, progress.position);
  const percent = knittingPercent(position, total);
  if (position === total) {
    const text = "Cada punto cuenta. Tu tejido está completo.";
    return {
      label: "¡Lo hiciste!",
      instruction: [{ kind: "text", text }],
      percent,
      finished: true,
    };
  }

  const index = lineIndexAt(L, position);
  const name =
    progress.mode === "col" ? "Columna" : settings.reading === "diagonal" ? "Diagonal" : "Fila";
  const instruction = runs(pattern.cells, currentBlock(L, { ...progress, position })).map(
    ({ color, count }): KnittingToken => ({
      kind: "color",
      hex: palette[color]?.hex ?? "transparent",
      name: color < 0 ? "Vacío" : (palette[color]?.name ?? "?"),
      count,
    }),
  );
  const line = L.lines[index]!;
  const direction = lineDirection(line, pattern.cols);
  const note = project.lineNotes?.[lineKey(settings, progress.mode, line)];
  return {
    label: `${name} ${index + 1} de ${L.lines.length}`,
    instruction,
    // "•": una línea de un solo punto no tiene dirección.
    ...(direction !== "•" && { before: direction }),
    ...(note && { notice: noteNotice(note) }),
    percent,
    finished: false,
  };
}

const stitchCount = (rounds: ExpandedRound[]) =>
  rounds.reduce((sum, r) => sum + r.stitches.length, 0);

export function fabricKnitting(
  fabric: Fabric,
  expanded: ExpandedRound[],
  warnings: Warning[][],
): KnittingView {
  const { shape, rounds, progress } = fabric;
  const step = currentStep(fabric, expanded);
  const index = step ? step.round : rounds.length - 1;
  const label = `${shape === "circle" ? "Vuelta" : "Fila"} ${index + 1} de ${rounds.length}`;
  const total = stitchCount(expanded);
  if (!step) {
    const instruction: KnittingToken[] = [{ kind: "text", text: "¡Tejido terminado!" }];
    return { label, instruction, percent: knittingPercent(total, total), finished: true };
  }

  const atoms = roundAtoms(fabric, expanded, index);
  const worked =
    stitchCount(expanded.slice(0, index)) +
    atoms.slice(0, step.from).reduce((sum, a) => sum + a.positions.length, 0);
  // Por vuelta, lo que no es tejer puntos no tiene paso propio: se dice junto a la vuelta.
  const extra = (...kinds: Atom["kind"][]) =>
    progress.mode === "round"
      ? atoms
          .filter((a) => kinds.includes(a.kind))
          .map((a) => a.text)
          .join(" · ")
      : "";
  const before = extra("start", "climb");
  const after = extra("join", "turn");

  const note = fabric.lineNotes?.[rounds[index]!.id];
  // Cabe un solo aviso: los de toda la vuelta van antes que los de una zona.
  const found = warnings[index]!;
  const warning = found.find((w) => w.kind !== "zone") ?? found[0];
  const notice: KnittingView["notice"] = note
    ? noteNotice(note)
    : warning && { kind: "warning", text: localText(shape, warningText(warning)) };

  return {
    label,
    instruction: [{ kind: "text", text: step.text }],
    ...(before && { before }),
    ...(after && { after }),
    ...(notice && { notice }),
    percent: knittingPercent(worked, total),
    finished: false,
  };
}
