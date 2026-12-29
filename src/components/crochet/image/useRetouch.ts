import { useCallback, useRef, useState } from "react";
import type { Project } from "@/lib/crochet/types";

type Change = (p: Project) => Project;
type Snapshot = Pick<Project, "palette" | "pattern">;

const STEPS = 60;
const snapshot = ({ palette, pattern }: Project): Snapshot => ({ palette, pattern });

/** Retouches and their undo history, which covers the cells and the palette. */
export function useRetouch({
  project,
  update,
}: {
  project: Project;
  update: (fn: Change) => void;
}) {
  const latest = useRef(project);
  latest.current = project;
  const write = useRef(update);
  write.current = update;
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const draft = useRef<Map<number, number> | null>(null);
  /** The stroke in progress: it is not part of the project until `commit`. */
  const [stroke, setStroke] = useState<Map<number, number> | null>(null);
  const [, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);

  const record = useCallback(
    (change: Change) => {
      const before = latest.current;
      const after = change(before);
      if (after === before) return;
      latest.current = after;
      if (before.pattern) {
        past.current = [...past.current, snapshot(before)].slice(-STEPS);
        future.current = [];
        changed();
      }
      write.current((p) => (p === before ? after : change(p)));
    },
    [changed],
  );

  const begin = useCallback(() => {
    draft.current = new Map();
    setStroke(new Map());
  }, []);

  const paint = useCallback((cell: number, color: number) => {
    const size = latest.current.pattern?.cells.length ?? 0;
    if (!draft.current || cell < 0 || cell >= size) return;
    draft.current.set(cell, color);
    setStroke(new Map(draft.current));
  }, []);

  const cancel = useCallback(() => {
    draft.current = null;
    setStroke(null);
  }, []);

  const commit = useCallback(() => {
    const painted = draft.current;
    cancel();
    if (!painted) return;
    record((p) => {
      if (!p.pattern) return p;
      const cells = p.pattern.cells.slice();
      for (const [cell, color] of painted) cells[cell] = color;
      if (cells.every((color, i) => color === p.pattern!.cells[i])) return p;
      return { ...p, pattern: { ...p.pattern, cells, edited: true } };
    });
  }, [cancel, record]);

  const travel = useCallback(
    (from: { current: Snapshot[] }, to: { current: Snapshot[] }) => {
      cancel();
      const target = from.current.at(-1);
      if (!target) return;
      from.current = from.current.slice(0, -1);
      to.current = [...to.current, snapshot(latest.current)];
      latest.current = { ...latest.current, ...target };
      write.current((p) => ({ ...p, ...target }));
      changed();
    },
    [cancel, changed],
  );
  const undo = useCallback(() => travel(past, future), [travel]);
  const redo = useCallback(() => travel(future, past), [travel]);

  const clear = useCallback(() => {
    past.current = [];
    future.current = [];
    cancel();
    changed();
  }, [cancel, changed]);

  return {
    stroke,
    begin,
    paint,
    commit,
    cancel,
    record,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    clear,
  };
}

export type Retouch = ReturnType<typeof useRetouch>;
