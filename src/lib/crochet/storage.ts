import type { Project } from "./types";
import { uid } from "./defaults";
import { projectSchema } from "./project-schema";
import { forgetUnsaved, readUnsaved, withUnsaved } from "./unsaved";

const DB = "crochet-studio", STORE = "kv", UNREADABLE = "unreadable", LIBRARY = "library";
/** Where versions with a single project kept it. */
const LEGACY = "current";
const projectKey = (id: string) => `project:${id}`;

export interface ProjectSummary { id: string; name: string; cols: number; rows: number; updated: number }

/** What is saved, without the projects themselves: they carry their images and are heavy to read. */
interface Library { active: string | null; items: ProjectSummary[] }

export interface StoredWork {
  /** Null together with `project` when there is nothing to open. */
  id: string | null;
  project: Project | null;
  /** Raw projects that failed validation, set aside so autosave cannot overwrite them. */
  unreadable: unknown[];
}

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

/** Runs one transaction and settles only once it is committed or aborted. */
async function readwrite(run: (store: IDBObjectStore) => void): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.oncomplete = () => res();
      // A full disk aborts the transaction without an error event.
      tx.onabort = () => rej(tx.error ?? new Error("El navegador canceló la operación"));
      run(tx.objectStore(STORE));
    });
  } finally {
    db.close();
  }
}

function read<T>(store: IDBObjectStore, key: string, then: (value: T | undefined) => void) {
  const request = store.get(key) as IDBRequest<T | undefined>;
  request.onsuccess = () => then(request.result);
}

const readLibrary = (store: IDBObjectStore, then: (library: Library) => void) =>
  read<Library>(store, LIBRARY, (library) => then(library ?? { active: null, items: [] }));

const without = (library: Library, id: string): Library => ({
  active: library.active === id ? null : library.active,
  items: library.items.filter((item) => item.id !== id),
});

function putProject(store: IDBObjectStore, library: Library, id: string, p: Project, activate: boolean): Library {
  const summary = { id, name: p.name, cols: p.settings.cols, rows: p.settings.rows, updated: Date.now() };
  const next = {
    active: activate ? id : (library.active ?? id),
    items: [summary, ...library.items.filter((item) => item.id !== id)],
  };
  store.put(p, projectKey(id));
  store.put(next, LIBRARY);
  return next;
}

function setAside(store: IDBObjectStore, work: StoredWork, copy: unknown) {
  work.unreadable = [...work.unreadable, copy];
  store.put(work.unreadable, UNREADABLE);
}

/** Opens a listed project; one that is gone or cannot be read leaves the list. */
function readProject(store: IDBObjectStore, library: Library, id: string, work: StoredWork) {
  read(store, projectKey(id), (stored) => {
    const parsed = projectSchema.safeParse(stored);
    if (parsed.success) {
      work.id = id;
      work.project = parsed.data;
      if (library.active !== id) store.put({ ...library, active: id }, LIBRARY);
      return;
    }
    if (stored !== undefined) setAside(store, work, stored);
    store.delete(projectKey(id));
    store.put(without(library, id), LIBRARY);
  });
}

/** `activate` makes it the project the app starts with; otherwise that one only changes if there is none. */
export async function saveProject(id: string, p: Project, activate = false) {
  projectSchema.parse(p); // never replace a good project with one that would not load
  const unsaved = readUnsaved(id);
  await readwrite((store) => readLibrary(store, (library) => putProject(store, library, id, p, activate)));
  // This save is newer than those changes, unless they were written while it was running.
  if (unsaved !== null && readUnsaved(id) === unsaved) forgetUnsaved(id);
}

/** Adds what was left unsaved when the page closed. If it cannot be stored now, it stays for the next time. */
async function restoreUnsaved(id: string, stored: Project): Promise<Project> {
  const unsaved = readUnsaved(id);
  if (unsaved === null) return stored;
  const restored = withUnsaved(stored, unsaved);
  if (!restored) {
    forgetUnsaved(id);
    return stored;
  }
  await saveProject(id, restored).catch(() => {});
  return restored;
}

async function openStored(pick: (store: IDBObjectStore, library: Library, work: StoredWork) => void): Promise<StoredWork> {
  const work: StoredWork = { id: null, project: null, unreadable: [] };
  await readwrite((store) =>
    read<unknown[]>(store, UNREADABLE, (copies) => {
      if (Array.isArray(copies)) work.unreadable = copies;
      readLibrary(store, (library) => pick(store, library, work));
    }),
  );
  if (work.id && work.project) work.project = await restoreUnsaved(work.id, work.project);
  return work;
}

/** The last opened project. Rejects when the browser cannot read, so callers can tell a failure from an empty store. */
export function loadProject(): Promise<StoredWork> {
  return openStored((store, library, work) =>
    read(store, LEGACY, (legacy) => {
      let known = library;
      if (legacy !== undefined) {
        const parsed = projectSchema.safeParse(legacy);
        if (parsed.success) known = putProject(store, library, uid(), parsed.data, true);
        else setAside(store, work, legacy);
        store.delete(LEGACY);
      }
      if (known.active) readProject(store, known, known.active, work);
    }),
  );
}

export function openProject(id: string): Promise<StoredWork> {
  return openStored((store, library, work) => readProject(store, library, id, work));
}

/** Latest change first. */
export async function listProjects(): Promise<ProjectSummary[]> {
  let items: ProjectSummary[] = [];
  await readwrite((store) => readLibrary(store, (library) => { items = library.items; }));
  return items.sort((a, b) => b.updated - a.updated);
}

export async function deleteProject(id: string) {
  await readwrite((store) => readLibrary(store, (library) => {
    store.delete(projectKey(id));
    store.put(without(library, id), LIBRARY);
  }));
  forgetUnsaved(id);
}

export async function discardUnreadable() {
  await readwrite((store) => store.delete(UNREADABLE));
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function download(data: unknown, name: string) {
  downloadBlob(new Blob([JSON.stringify(data)], { type: "application/json" }), name);
}

export function exportProject(p: Project) {
  download(p, `${p.name.replace(/[^\w-]+/g, "_") || "patron"}.json`);
}

/** One file per copy: each has the same shape as an exported project. */
export function downloadUnreadable(copies: unknown[]) {
  copies.forEach((copy, i) => download(copy, `proyecto_no_leido_${i + 1}.json`));
}

export async function importProject(file: File): Promise<Project> {
  if(file.size>75*1024*1024) throw new Error("El proyecto supera 75 MB");
  return projectSchema.parse(JSON.parse(await file.text()));
}
