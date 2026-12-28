import type { Project } from "./types";
import { projectSchema } from "./project-schema";

const DB = "crochet-studio", STORE = "kv", KEY = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function saveProject(p: Project) {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(p, KEY);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

export async function loadProject(): Promise<Project | null> {
  try {
    const db = await open();
    return await new Promise((res) => {
      const r = db.transaction(STORE).objectStore(STORE).get(KEY);
      r.onsuccess = () => { db.close(); const parsed=projectSchema.safeParse(r.result); res(parsed.success?parsed.data:null); };
      r.onerror = () => res(null);
    });
  } catch { return null; }
}

export function exportProject(p: Project) {
  const blob = new Blob([JSON.stringify(p)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${p.name.replace(/[^\w-]+/g, "_") || "patron"}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importProject(file: File): Promise<Project> {
  if(file.size>75*1024*1024) throw new Error("El proyecto supera 75 MB");
  return projectSchema.parse(JSON.parse(await file.text()));
}
