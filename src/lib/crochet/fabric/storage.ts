import { read, readwrite } from "../db";
import { downloadBlob } from "../storage";
import { createUnsaved } from "../unsaved";
import { fabricSchema } from "./schema";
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

/** `activate` makes it the fabric `loadFabric` gives; otherwise that one only changes if there is none. */
export async function saveFabric(id: string, f: Fabric, activate = false): Promise<void> {
  fabricSchema.parse(f); // never replace a good fabric with one that would not load
  const unsaved = fabricUnsaved.read(id);
  await readwrite((store) =>
    readLibrary(store, (library) => {
      const summary = { id, name: f.name, shape: f.shape, rounds: f.rounds.length };
      store.put(f, fabricKey(id));
      store.put(
        {
          active: activate ? id : (library.active ?? id),
          items: [
            { ...summary, updated: Date.now() },
            ...library.items.filter((item) => item.id !== id),
          ],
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
  return { id: found.id, fabric: await restoreUnsaved(found.id, found.fabric), unreadable };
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
