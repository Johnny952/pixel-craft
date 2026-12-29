import type { Project } from "./types";
import { read, readwrite } from "./db";
import { emptyProject, uid } from "./defaults";
import { imageKnitting, projectStarted } from "./knitting";
import { projectSchema } from "./project-schema";
import { adoptPattern } from "./recalculation";
import { createDrawings, projectThumb } from "./thumbnail";
import { forgetUnsaved, readUnsaved, withUnsaved } from "./unsaved";

const UNREADABLE = "unreadable", LIBRARY = "library";
/** Where versions with a single project kept it. */
const LEGACY = "current";
const projectKey = (id: string) => `project:${id}`;

export interface ProjectSummary {
  id: string; name: string; cols: number; rows: number; updated: number;
  // Missing in libraries saved by earlier versions.
  percent?: number; started?: boolean; step?: string; thumb?: string;
  /** A new project nothing was done to, so there is no work to go on with yet. */
  untouched?: boolean;
}

/** What is saved, without the projects themselves: they carry their images and are heavy to read. */
interface Library { active: string | null; items: ProjectSummary[] }

export interface StoredWork {
  /** Null together with `project` when there is nothing to open. */
  id: string | null;
  project: Project | null;
  /** Raw projects that failed validation, set aside so autosave cannot overwrite them. */
  unreadable: unknown[];
}

const readLibrary = (store: IDBObjectStore, then: (library: Library) => void) =>
  read<Library>(store, LIBRARY, (library) => then(library ?? { active: null, items: [] }));

const without = (library: Library, id: string): Library => ({
  active: library.active === id ? null : library.active,
  items: library.items.filter((item) => item.id !== id),
});

const drawings = createDrawings();

export { projectStarted };

/** Compares saved data, whatever the order of the keys. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) =>
    same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

/** Still exactly a new project: changing anything, even only its name, makes it a work. */
export const isUntouched = (p: Project) => same(p, emptyProject());

function summarize(id: string, p: Project, previous?: ProjectSummary): ProjectSummary {
  let thumb = previous?.thumb;
  try {
    thumb = drawings.of(id, [p.pattern, p.palette], () => projectThumb(p), thumb);
  } catch { /* a drawing is never worth losing a save or keeping a work closed */ }
  return {
    id, name: p.name, cols: p.settings.cols, rows: p.settings.rows, updated: Date.now(),
    started: projectStarted(p),
    ...(p.pattern && { percent: imageKnitting(p).percent }),
    ...(previous?.step !== undefined && { step: previous.step }),
    ...(thumb && { thumb }),
    ...(isUntouched(p) && { untouched: true }),
  };
}

function putProject(store: IDBObjectStore, library: Library, id: string, p: Project, activate: boolean): Library {
  const summary = summarize(id, p, library.items.find((item) => item.id === id));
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
      work.project = adoptPattern(parsed.data);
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
  await readwrite((store) =>
    readLibrary(store, (library) => {
      if (!activate) {
        putProject(store, library, id, p, false);
        return;
      }
      read(store, LEGACY, (legacy) => {
        // Moved to the list first: left there, the next load would open it instead of this one.
        const parsed = projectSchema.safeParse(legacy);
        if (parsed.success) store.delete(LEGACY);
        const known = parsed.success
          ? putProject(store, library, uid(), parsed.data, false)
          : library;
        putProject(store, known, id, p, true);
      });
    }),
  );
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

/**
 * Fills in what a summary written by an earlier version lacks. It is not a change to the work, so its
 * date, its step and its place stay. Nothing is written if there is nothing new to say.
 */
async function completeSummary(id: string) {
  await readwrite((store) => readLibrary(store, (library) => {
    const old = library.items.find((item) => item.id === id);
    if (!old || (old.started !== undefined && old.thumb !== undefined)) return;
    read(store, projectKey(id), (stored) => {
      const parsed = projectSchema.safeParse(stored);
      if (!parsed.success) return;
      const { thumb, percent, started, untouched } = summarize(id, parsed.data, old);
      const found = {
        ...(thumb !== undefined && { thumb }),
        ...(percent !== undefined && { percent }),
        ...(started !== undefined && { started }),
        ...(untouched && { untouched }),
      };
      const completed = { ...old, ...found };
      if (same(completed, old)) return;
      store.put({ ...library, items: library.items.map((item) => (item === old ? completed : item)) }, LIBRARY);
    });
  }));
}

async function openStored(pick: (store: IDBObjectStore, library: Library, work: StoredWork) => void): Promise<StoredWork> {
  const work: StoredWork = { id: null, project: null, unreadable: [] };
  await readwrite((store) =>
    read<unknown[]>(store, UNREADABLE, (copies) => {
      if (Array.isArray(copies)) work.unreadable = copies;
      readLibrary(store, (library) => pick(store, library, work));
    }),
  );
  if (work.id && work.project) {
    // Adopted again: the changes left to save may carry a pattern from before the marks.
    work.project = adoptPattern(await restoreUnsaved(work.id, work.project));
    await completeSummary(work.id).catch(() => {}); // the work opens with or without it
  }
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

/** Notes where the work was left, without counting as a change. */
export async function rememberStep(id: string, step: string) {
  await readwrite((store) => readLibrary(store, (library) => {
    const items = library.items.map((item) => (item.id === id ? { ...item, step } : item));
    store.put({ ...library, items }, LIBRARY);
  }));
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
  drawings.forget(id);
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
