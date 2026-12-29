import { read, readwrite } from "../db";
import { fabricKnitting } from "../knitting";
import { downloadBlob } from "../storage";
import { createDrawings, fabricThumb } from "../thumbnail";
import { createUnsaved } from "../unsaved";
import { expand, type ExpandedRound } from "./expand";
import { fabricSchema } from "./schema";
import { roundAtoms } from "./steps";
import type { Fabric } from "./types";

/** Fabrics have their own keys, so an earlier version of the app ignores them. */
const LIBRARY = "tejidos:library",
  UNREADABLE = "tejidos:unreadable";
const fabricKey = (id: string) => `tejido:${id}`;

export type FabricSummary = {
  id: string;
  name: string;
  shape: Fabric["shape"];
  rounds: number;
  updated: number;
  // Missing in libraries saved by earlier versions.
  percent?: number;
  started?: boolean;
  step?: string;
  thumb?: string;
};

type Library = { active: string | null; items: FabricSummary[] };

export const fabricUnsaved = createUnsaved<Fabric>("tejido-unsaved:", (raw) =>
  fabricSchema.parse(raw),
);

const readLibrary = (store: IDBObjectStore, then: (library: Library) => void) =>
  read<Library>(store, LIBRARY, (library) => then(library ?? { active: null, items: [] }));

const without = (library: Library, id: string): Library => ({
  active: library.active === id ? null : library.active,
  items: library.items.filter((item) => item.id !== id),
});

const drawings = createDrawings();

/** What the stitches depend on; knitting on changes none of it. */
const stitchesOf = (f: Fabric) => [f.rounds, f.shape, f.foundation, f.stitchHeight] as const;

let expanded: { from: readonly unknown[]; rounds: ExpandedRound[] } | null = null;

/** Every stitch saves, so the last expansion is kept. */
function expandOnce(f: Fabric): ExpandedRound[] {
  const from = stitchesOf(f);
  if (!expanded || from.some((value, i) => value !== expanded!.from[i])) {
    expanded = { from, rounds: expand(f) };
  }
  return expanded.rounds;
}

/** The ring or the foundation chain comes first and is not a stitch yet. */
export function fabricStarted(f: Fabric, stitches = expandOnce(f)): boolean {
  const { round, done } = f.progress;
  return (
    round > 0 ||
    (done > 0 &&
      roundAtoms(f, stitches, 0)
        .slice(0, done)
        .some((atom) => atom.positions.length > 0))
  );
}

function summarize(id: string, f: Fabric, previous?: FabricSummary): FabricSummary {
  const stitches = expandOnce(f);
  // The warnings only word the notice, which a summary does not show.
  const { percent } = fabricKnitting(
    f,
    stitches,
    stitches.map(() => []),
  );
  let thumb = previous?.thumb;
  try {
    thumb = drawings.of(id, [f.color, ...stitchesOf(f)], () => fabricThumb(f), thumb);
  } catch {
    // A drawing is never worth losing a save or keeping a work closed.
  }
  return {
    id,
    name: f.name,
    shape: f.shape,
    rounds: f.rounds.length,
    updated: Date.now(),
    percent,
    started: fabricStarted(f, stitches),
    ...(previous?.step !== undefined && { step: previous.step }),
    ...(thumb && { thumb }),
  };
}

/** `activate` makes it the fabric `loadFabric` gives; otherwise that one only changes if there is none. */
export async function saveFabric(id: string, f: Fabric, activate = false): Promise<void> {
  fabricSchema.parse(f); // never replace a good fabric with one that would not load
  const unsaved = fabricUnsaved.read(id);
  await readwrite((store) =>
    readLibrary(store, (library) => {
      const summary = summarize(
        id,
        f,
        library.items.find((item) => item.id === id),
      );
      store.put(f, fabricKey(id));
      store.put(
        {
          active: activate ? id : (library.active ?? id),
          items: [summary, ...library.items.filter((item) => item.id !== id)],
        },
        LIBRARY,
      );
    }),
  );
  // This save is newer than those changes, unless they were written while it was running.
  if (unsaved !== null && fabricUnsaved.read(id) === unsaved) fabricUnsaved.forget(id);
}

/** Opens a listed fabric; one that is gone or cannot be read leaves the list, the latter set aside. */
function readFabric(
  store: IDBObjectStore,
  library: Library,
  id: string,
  copies: unknown[],
  then: (fabric: Fabric) => void,
) {
  read(store, fabricKey(id), (stored) => {
    const parsed = fabricSchema.safeParse(stored);
    if (parsed.success) {
      if (library.active !== id) store.put({ ...library, active: id }, LIBRARY);
      then(parsed.data);
      return;
    }
    if (stored !== undefined) {
      copies.push(stored);
      store.put(copies, UNREADABLE);
    }
    store.delete(fabricKey(id));
    store.put(without(library, id), LIBRARY);
  });
}

/** Adds what was left unsaved when the page closed. If it cannot be stored now, it stays for the next time. */
async function restoreUnsaved(id: string, stored: Fabric): Promise<Fabric> {
  const unsaved = fabricUnsaved.read(id);
  if (unsaved === null) return stored;
  const restored = fabricUnsaved.merge(stored, unsaved);
  if (!restored) {
    fabricUnsaved.forget(id);
    return stored;
  }
  await saveFabric(id, restored).catch(() => {});
  return restored;
}

/**
 * Fills in what a summary written by an earlier version lacks. It is not a change to the work, so its
 * date, its step and its place stay. Nothing is written if there is nothing new to say.
 */
async function completeSummary(id: string): Promise<void> {
  await readwrite((store) =>
    readLibrary(store, (library) => {
      const old = library.items.find((item) => item.id === id);
      if (!old || (old.started !== undefined && old.thumb !== undefined)) return;
      read(store, fabricKey(id), (stored) => {
        const parsed = fabricSchema.safeParse(stored);
        if (!parsed.success) return;
        const { thumb, percent, started } = summarize(id, parsed.data, old);
        // Without a drawing, the rest was already filled in by an earlier opening.
        if (thumb === old.thumb && percent === old.percent && started === old.started) return;
        const completed = { ...old, percent, started, ...(thumb !== undefined && { thumb }) };
        const items = library.items.map((item) => (item === old ? completed : item));
        store.put({ ...library, items }, LIBRARY);
      });
    }),
  );
}

/** Opens the fabric `pick` names, or the active one. */
async function openStored(pick?: string) {
  let id: string | null = null;
  let fabric: Fabric | null = null;
  let copies: unknown[] = [];
  await readwrite((store) =>
    read<unknown[]>(store, UNREADABLE, (earlier) => {
      if (Array.isArray(earlier)) copies = earlier;
      readLibrary(store, (library) => {
        const wanted = pick ?? library.active;
        if (wanted === null) return;
        readFabric(store, library, wanted, copies, (found) => {
          id = wanted;
          fabric = found;
        });
      });
    }),
  );
  const unreadable = copies.length > 0;
  // TypeScript does not see the assignments made inside the transaction.
  const found = { id: id as string | null, fabric: fabric as Fabric | null };
  if (found.id === null || found.fabric === null) {
    return { id: null, fabric: null, unreadable };
  }
  const restored = await restoreUnsaved(found.id, found.fabric);
  await completeSummary(found.id).catch(() => {}); // the work opens with or without it
  return { id: found.id, fabric: restored, unreadable };
}

/** The last opened fabric. `unreadable` tells there are damaged ones set aside. */
export function loadFabric(): Promise<
  | { id: string; fabric: Fabric; unreadable: boolean }
  | { id: null; fabric: null; unreadable: boolean }
> {
  return openStored();
}

export async function openFabric(id: string): Promise<Fabric | null> {
  return (await openStored(id)).fabric;
}

/** Notes where the work was left, without counting as a change. */
export async function rememberStep(id: string, step: string): Promise<void> {
  await readwrite((store) =>
    readLibrary(store, (library) => {
      const items = library.items.map((item) => (item.id === id ? { ...item, step } : item));
      store.put({ ...library, items }, LIBRARY);
    }),
  );
}

/** Latest change first. */
export async function listFabrics(): Promise<FabricSummary[]> {
  let items: FabricSummary[] = [];
  await readwrite((store) =>
    readLibrary(store, (library) => {
      items = library.items;
    }),
  );
  return items.sort((a, b) => b.updated - a.updated);
}

export async function deleteFabric(id: string): Promise<void> {
  await readwrite((store) =>
    readLibrary(store, (library) => {
      store.delete(fabricKey(id));
      store.put(without(library, id), LIBRARY);
    }),
  );
  fabricUnsaved.forget(id);
  drawings.forget(id);
}

/** Una copia por cada tejido apartado, tal como se encontró. */
export async function downloadUnreadableFabrics(): Promise<void> {
  let copies: unknown[] = [];
  await readwrite((store) =>
    read<unknown[]>(store, UNREADABLE, (found) => {
      copies = found ?? [];
    }),
  );
  copies.forEach((copy, i) =>
    downloadBlob(
      new Blob([JSON.stringify(copy)], { type: "application/json" }),
      `tejido_no_leido_${i + 1}.json`,
    ),
  );
}

export async function discardUnreadableFabric(): Promise<void> {
  await readwrite((store) => store.delete(UNREADABLE));
}

export function exportFabric(f: Fabric): void {
  const name = f.name.replace(/[^\w-]+/g, "_") || "tejido";
  downloadBlob(new Blob([JSON.stringify(f)], { type: "application/json" }), `${name}.json`);
}
