import type { Project } from "./types";
import { projectSchema } from "./project-schema";

const DB = "crochet-studio", STORE = "kv", KEY = "current", UNREADABLE = "unreadable";

export interface StoredWork {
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

export async function saveProject(p: Project) {
  projectSchema.parse(p); // never replace a good project with one that would not load
  await readwrite((store) => store.put(p, KEY));
}

/** Rejects when the browser cannot read, so callers can tell a failure from an empty store. */
export async function loadProject(): Promise<StoredWork> {
  const work: StoredWork = { project: null, unreadable: [] };
  await readwrite((store) => {
    const copies = store.get(UNREADABLE);
    copies.onsuccess = () => {
      if (Array.isArray(copies.result)) work.unreadable = copies.result;
      const current = store.get(KEY);
      current.onsuccess = () => {
        if (current.result === undefined) return;
        const parsed = projectSchema.safeParse(current.result);
        if (parsed.success) { work.project = parsed.data; return; }
        work.unreadable = [...work.unreadable, current.result];
        store.put(work.unreadable, UNREADABLE);
        store.delete(KEY);
      };
    };
  });
  return work;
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
