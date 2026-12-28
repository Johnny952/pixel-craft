import { useCallback, useEffect, useRef, useState } from "react";
import { uid } from "@/lib/crochet/defaults";
import { rewindProgress } from "@/lib/crochet/fabric/steps";
import {
  discardUnreadableFabric,
  fabricUnsaved,
  loadFabric,
  openFabric,
  saveFabric,
} from "@/lib/crochet/fabric/storage";
import type { Fabric } from "@/lib/crochet/fabric/types";
import type { LineNotes } from "@/lib/crochet/types";
import type { SaveStatus } from "./use-project";

export type FabricUpdater = (fn: (f: Fabric) => Fabric) => void;

const HISTORY = 100;
/** Changes of name, colour or size closer than this are undone together. */
const MERGE_MS = 600;

/** A fabric of the history, and how much had been knitted when it was left. */
interface Version {
  fabric: Fabric;
  knitted: number;
}

/** The fabric on screen, the name it is stored under and, only in memory, its other versions. */
interface Doc {
  id: string;
  fabric: Fabric | null;
  past: Version[];
  future: Version[];
  /** Goes up each time the position moves by hand: a version left before that has an old position. */
  knitted: number;
  /** When the last change happened, if the next one may be undone together with it. */
  mergeAt: number | null;
}

const fresh = (id: string, fabric: Fabric | null): Doc => ({
  id,
  fabric,
  past: [],
  future: [],
  knitted: 0,
  mergeAt: null,
});

const sameStitches = (a: Fabric, b: Fabric) =>
  a.shape === b.shape && a.foundation === b.foundation && a.rounds === b.rounds;

const left = (d: Doc): Version => ({ fabric: d.fabric!, knitted: d.knitted });

function designed(d: Doc, next: Fabric, now: number): Doc {
  const before = d.fabric!;
  const minor = sameStitches(before, next);
  const merge = minor && d.mergeAt !== null && now - d.mergeAt < MERGE_MS;
  return {
    ...d,
    fabric: { ...next, progress: rewindProgress(before, next) },
    past: merge ? d.past : [...d.past, left(d)].slice(-HISTORY),
    future: [],
    mergeAt: minor ? now : null,
  };
}

/** Changing the mode only moves `done`, to the start of its step, and that is not knitting. */
function tracked(d: Doc, next: Fabric): Doc {
  const was = d.fabric!.progress,
    now = next.progress;
  const moved = was.round !== now.round || (was.mode === now.mode && was.done !== now.done);
  return { ...d, fabric: next, knitted: d.knitted + (moved ? 1 : 0) };
}

/**
 * `version` as a design: the time stays that of `current`, and so do the notes of the rounds both
 * have. A round that `current` lacks brings the note it had. The progress stays too, unless
 * nothing was knitted since that version was left: then it returns to where it was.
 */
function restored(d: Doc, { fabric: version, knitted }: Version): Fabric {
  const current = d.fabric!;
  const { progress, workedSeconds } = current;
  const present = new Set(current.rounds.map((r) => r.id));
  const lineNotes: LineNotes = {};
  for (const { id } of version.rounds) {
    const note = (present.has(id) ? current : version).lineNotes?.[id];
    if (note) lineNotes[id] = note;
  }
  const kept = Object.keys(lineNotes).length ? lineNotes : undefined;
  const next = { ...version, progress, lineNotes: kept, workedSeconds };
  return {
    ...next,
    progress:
      knitted === d.knitted
        ? { ...version.progress, mode: progress.mode }
        : rewindProgress(current, next),
  };
}

function undone(d: Doc): Doc {
  const version = d.past[d.past.length - 1];
  if (!d.fabric || !version) return d;
  return {
    ...d,
    fabric: restored(d, version),
    past: d.past.slice(0, -1),
    future: [left(d), ...d.future],
    mergeAt: null,
  };
}

function redone(d: Doc): Doc {
  const [version, ...future] = d.future;
  if (!d.fabric || !version) return d;
  return {
    ...d,
    fabric: restored(d, version),
    past: [...d.past, left(d)],
    future,
    mergeAt: null,
  };
}

export function useFabric() {
  const [doc, setDoc] = useState<Doc>(() => fresh(uid(), null));
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<SaveStatus>("idle");
  const [unreadable, setUnreadable] = useState(false);
  const latest = useRef(doc);
  latest.current = doc;
  const persisted = useRef(doc); // the last state known to be in the browser; another fabric is unsaved
  const leaving = useRef(() => {});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writable = loaded && saved !== "blocked";

  useEffect(() => {
    let cancelled = false;
    loadFabric()
      .then((work) => {
        if (cancelled) return;
        setUnreadable(work.unreadable);
        if (work.id !== null) {
          const next = fresh(work.id, work.fabric);
          persisted.current = next;
          setDoc(next);
          setSaved("saved");
        }
        setLoaded(true);
      })
      .catch(() => {
        // Something may be stored that we could not read: saving now could overwrite it.
        if (cancelled) return;
        setSaved("blocked");
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isPersisted = useCallback(
    (d: Doc) => d.id === persisted.current.id && d.fabric === persisted.current.fabric,
    [],
  );

  /** Each fabric is saved under its own id, so a save that ends after switching cannot land on another one. */
  const persist = useCallback(async (d: Doc) => {
    if (!d.fabric) return true;
    const current = () => latest.current.id === d.id && latest.current.fabric === d.fabric;
    try {
      await saveFabric(d.id, d.fabric);
      if (latest.current.id === d.id) persisted.current = d;
      if (current()) setSaved("saved");
      return true;
    } catch {
      if (current()) setSaved("error");
      return false;
    }
  }, []);

  useEffect(() => {
    if (!writable || isPersisted(doc)) return;
    setSaved("saving");
    timer.current = setTimeout(() => void persist(doc), 600);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [doc, writable, persist, isPersisted]);

  /** Saves now whatever is pending. False when there is work that could not be saved. */
  const flush = useCallback(async () => {
    if (isPersisted(latest.current)) return true;
    if (!writable) return false;
    if (timer.current) clearTimeout(timer.current);
    return persist(latest.current);
  }, [writable, persist, isPersisted]);

  useEffect(() => {
    if (!writable) return;
    // Only unsaved work: an idle tab must not overwrite what another tab saved later.
    const keep = () => {
      const was = persisted.current,
        now = latest.current;
      if (isPersisted(now)) return true;
      // A fabric never stored has nothing to add this to.
      if (!was.fabric || !now.fabric || now.id !== was.id) return false;
      return fabricUnsaved.keep(now.id, was.fabric, now.fabric);
    };
    const leave = () => {
      keep(); // the save may not finish if the page is closing
      void flush();
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") leave();
    };
    // Coming back loads what was kept: a save still running then could end after that load and be missed.
    leaving.current = () => {
      if (!keep()) void flush();
    };
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [writable, flush, isPersisted]);
  // Going to another section closes this one without a pagehide.
  useEffect(() => () => leaving.current(), []);

  const discardUnreadable = useCallback(async () => {
    await discardUnreadableFabric();
    setUnreadable(false);
  }, []);

  const show = useCallback(
    (next: Doc, stored = true) => {
      void flush(); // what was changed while the other fabric was opening
      latest.current = next;
      if (stored) persisted.current = next;
      setDoc(next);
    },
    [flush],
  );

  /** Adds a fabric and opens it. False, staying in the current one, when it cannot be stored. */
  const create = useCallback(
    async (f: Fabric) => {
      const next = fresh(uid(), f);
      if (saved !== "blocked") {
        try {
          await saveFabric(next.id, f, true);
        } catch {
          return false;
        }
      }
      show(next, saved !== "blocked");
      if (saved !== "blocked") setSaved("saved");
      return true;
    },
    [saved, show],
  );

  /** False when the fabric is gone or could not be read; the current one stays open. */
  const open = useCallback(
    async (id: string) => {
      // What is on screen is never older than what is stored: only its history goes.
      if (id === latest.current.id && latest.current.fabric) {
        setDoc((d) => fresh(d.id, d.fabric));
        return true;
      }
      const fabric = await openFabric(id);
      if (!fabric) {
        // A damaged fabric was set aside just now; openFabric does not tell it from a missing one.
        setUnreadable((await loadFabric()).unreadable);
        return false;
      }
      show(fresh(id, fabric));
      setSaved("saved");
      return true;
    },
    [show],
  );

  const { id, fabric, past, future } = doc;
  const choosing = loaded && fabric === null;

  // Bound to this fabric: something that finishes after switching must not change another one.
  const change = useCallback(
    (fn: (f: Fabric) => Fabric, apply: (d: Doc, next: Fabric) => Doc) =>
      setDoc((d) => {
        if (d.id !== id || !d.fabric) return d;
        const next = fn(d.fabric);
        return next === d.fabric ? d : apply(d, next);
      }),
    [id],
  );
  /** A change to the design: it can be undone, and rewinds the progress if it touches what was worked. */
  const design: FabricUpdater = useCallback(
    (fn) => {
      const now = Date.now(); // outside the updater, which React may run twice
      change(fn, (d, next) => designed(d, next, now));
    },
    [change],
  );
  /** Progress, notes and time: not part of the history. */
  const track: FabricUpdater = useCallback((fn) => change(fn, tracked), [change]);
  const undo = useCallback(() => setDoc(undone), []);
  const redo = useCallback(() => setDoc(redone), []);

  return {
    id,
    fabric,
    loaded,
    choosing,
    saved,
    unreadable,
    design,
    track,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    create,
    open,
    flush,
    discardUnreadable,
  };
}
