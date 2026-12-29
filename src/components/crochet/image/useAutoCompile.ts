// Calculates the pattern by itself, without ever replacing manual work.
import { useEffect, useRef, useState } from "react";
import type { Updater } from "@/hooks/use-project";
import { hexToRgb } from "@/lib/crochet/color";
import { applyCompilation, compilationLoss } from "@/lib/crochet/compilation-result";
import type { CompileResult } from "@/lib/crochet/pipeline";
import {
  colorCountChanged,
  inputMarks,
  readingChange,
  recalculation,
  settingsAfterCompile,
} from "@/lib/crochet/recalculation";
import { rasterize } from "@/lib/crochet/render";
import { physicalDimensions, worldSize } from "@/lib/crochet/stitches";
import type { InputPart, Project } from "@/lib/crochet/types";

/** How long the inputs must stay still before calculating while they are being adjusted. */
const SETTLE_MS = 300;

export interface AutoCompile {
  state: "idle" | "working" | "error" | "ask";
  changed: InputPart[];
  /** What updating would lose, or null. */
  loss: string | null;
  /** There is a pattern already, which a failure leaves in place. */
  hasPattern: boolean;
  /** Calculates now: the answer to "Actualizar" and "Reintentar". */
  run(): void;
}

const inputKey = (project: Project) => JSON.stringify(inputMarks(project));

/** A new palette from the photo, instead of the yarns there are. */
const takesNewColors = (project: Project) =>
  project.compile.autoPalette || colorCountChanged(project);

/** Whether nothing a result depends on, or would replace, is different. */
const untouched = (now: Project, then: Project) =>
  now.pattern === then.pattern &&
  now.palette === then.palette &&
  now.progress === then.progress &&
  now.lineNotes === then.lineNotes &&
  inputKey(now) === inputKey(then);

function lossOf(project: Project): string | null {
  const { cols, rows } = physicalDimensions(project.settings);
  const losses = [compilationLoss(project, cols, rows)];
  if (project.pattern?.paletteEdited && takesNewColors(project))
    losses.push("Se cambiarán tus hilos por colores nuevos de la foto.");
  losses.push(readingChange(project));
  return losses.filter(Boolean).join("\n") || null;
}

export function useAutoCompile({
  project,
  update,
  active,
  onReplaced,
  hold = false,
}: {
  project: Project;
  update: Updater;
  /** The screen on view needs the pattern. */
  active: boolean;
  /** The pattern is another one now. */
  onReplaced: () => void;
  /** There is something to redo on view: calculating has to be asked for. */
  hold?: boolean;
}): AutoCompile {
  const latest = useRef(project);
  latest.current = project;
  const worker = useRef<Worker | null>(null);
  const newest = useRef(0); // only the answer to the newest request counts
  const settled = useRef(false); // already on screen: further changes are adjustments
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null); // inputs of the failed request
  const [again, setAgain] = useState(0);
  const delivery = useRef<{ accepted: boolean } | null>(null); // a result on its way to the screen

  useEffect(() => {
    const w = new Worker(new URL("../../../lib/crochet/compile.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    return () => {
      // A counter, not a DOM node: the value at cleanup is the one wanted.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      newest.current++;
      w.terminate();
      worker.current = null;
    };
  }, []);

  const run = async () => {
    const w = worker.current;
    const snapshot = latest.current;
    if (!w || !snapshot.layers.some((l) => l.visible)) return;
    const id = ++newest.current;
    setBusy(true);
    setFailed(null);

    const fail = () => {
      if (id !== newest.current) return;
      setBusy(false);
      setFailed(inputKey(snapshot));
    };
    /** The request no longer fits the project: drop it, and calculate again if nothing else will. */
    const discard = () => {
      setBusy(false);
      if (inputKey(latest.current) === inputKey(snapshot)) setAgain((n) => n + 1);
    };

    try {
      const size = worldSize(snapshot.settings);
      const image = await rasterize(snapshot.layers, size.width, size.height);
      if (id !== newest.current) return;
      if (!untouched(latest.current, snapshot)) return discard();
      const { cols, rows } = physicalDimensions(snapshot.settings);
      const opts = takesNewColors(snapshot)
        ? { ...snapshot.compile, autoPalette: true }
        : snapshot.compile;
      w.onmessage = (e: MessageEvent<{ id: number; result?: CompileResult; error?: string }>) => {
        if (e.data.id !== id || id !== newest.current) return;
        if (!e.data.result) return fail();
        if (!untouched(latest.current, snapshot)) return discard();
        let compiled: Project;
        try {
          compiled = applyCompilation(latest.current, e.data.result, cols, rows, opts);
        } catch {
          return fail();
        }
        const { palette, pattern, progress, lineNotes } = compiled;
        // An edit not rendered yet is only seen in here.
        const sent = { accepted: false };
        delivery.current = sent;
        update((p) => {
          if (!untouched(p, snapshot)) return p;
          sent.accepted = true;
          // `p` still holds the previous pattern, which decides the reading.
          return { ...p, settings: settingsAfterCompile(p), palette, pattern, progress, lineNotes };
        });
        setBusy(false);
      };
      w.onerror = fail;
      const req = {
        w: image.width,
        h: image.height,
        rgba: image.data,
        cols,
        rows,
        opts,
        palette: snapshot.palette.map((c) => hexToRgb(c.hex)),
      };
      w.postMessage({ id, req }, [image.data.buffer]);
    } catch {
      fail();
    }
  };

  // Runs after the render that applied, or refused, the result.
  useEffect(() => {
    const sent = delivery.current;
    if (!sent) return;
    delivery.current = null;
    if (sent.accepted) onReplaced();
    else setAgain((n) => n + 1);
  });

  const { state: due, changed } = recalculation(project);
  // Undoing lifts the protection of a retouched pattern: replacing it would lose the redo.
  const state = hold && due === "auto" ? "ask" : due;
  const key = inputKey(project);
  const auto = state === "auto";

  useEffect(() => {
    if (!active) {
      settled.current = false;
      return;
    }
    if (!auto) {
      settled.current = true;
      return;
    }
    // At once on entering; after a pause while adjusting.
    const timer = setTimeout(
      () => {
        settled.current = true;
        void run();
      },
      settled.current ? SETTLE_MS : 0,
    );
    return () => clearTimeout(timer);
    // `run` reads the project through a ref: only these decide when to calculate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, auto, key, again]);

  return {
    state: busy ? "working" : failed === key ? "error" : state === "ask" ? "ask" : "idle",
    changed,
    loss: lossOf(project),
    hasPattern: !!project.pattern,
    run: () => void run(),
  };
}
