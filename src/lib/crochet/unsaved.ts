import type { Project } from "./types";
import { projectSchema } from "./project-schema";

/**
 * Changes that were still unsaved when the page was left. A browser does not wait for IndexedDB while it
 * unloads a page, but a localStorage write is done when it returns. Only the parts that changed are kept:
 * the whole project, with its images, may not fit. Without localStorage everything works as if there were none.
 */
const keyOf = (id: string) => `punto-unsaved:${id}`;

export function keepUnsaved(id: string, stored: Project, latest: Project) {
  const changed: Record<string, unknown> = {};
  const removed: string[] = []; // JSON drops undefined
  for (const key of new Set([...Object.keys(stored), ...Object.keys(latest)]) as Set<keyof Project>) {
    if (latest[key] === stored[key]) continue;
    if (latest[key] === undefined) removed.push(key);
    else changed[key] = latest[key];
  }
  try { localStorage.setItem(keyOf(id), JSON.stringify({ changed, removed })); } catch { /* full or blocked */ }
}

export function readUnsaved(id: string): string | null {
  try { return localStorage.getItem(keyOf(id)); } catch { return null; }
}

export function forgetUnsaved(id: string) {
  try { localStorage.removeItem(keyOf(id)); } catch { /* blocked */ }
}

/** The stored project with those changes, or null when they do not make a valid one. */
export function withUnsaved(stored: Project, raw: string): Project | null {
  try {
    const { changed, removed } = JSON.parse(raw) as { changed: object; removed: string[] };
    const merged: Record<string, unknown> = { ...stored, ...changed };
    for (const key of removed) delete merged[key];
    return projectSchema.parse(merged);
  } catch {
    return null;
  }
}
