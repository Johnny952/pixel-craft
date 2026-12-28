import type { Project } from "./types";
import { projectSchema } from "./project-schema";

/**
 * Changes that were still unsaved when the page was left. A browser does not wait for IndexedDB while it
 * unloads a page, but a localStorage write is done when it returns. Only the parts that changed are kept:
 * a whole project, with its images, may not fit. Without localStorage everything works as if there were none.
 */
export function createUnsaved<T extends object>(prefix: string, parse: (raw: unknown) => T) {
  const keyOf = (id: string) => `${prefix}${id}`;
  return {
    /** False when they could not be kept. */
    keep(id: string, stored: T, latest: T): boolean {
      const changed: Record<string, unknown> = {};
      const removed: string[] = []; // JSON drops undefined
      for (const key of new Set([...Object.keys(stored), ...Object.keys(latest)]) as Set<
        keyof T & string
      >) {
        if (latest[key] === stored[key]) continue;
        if (latest[key] === undefined) removed.push(key);
        else changed[key] = latest[key];
      }
      try {
        localStorage.setItem(keyOf(id), JSON.stringify({ changed, removed }));
        return true;
      } catch {
        return false; // full or blocked
      }
    },
    read(id: string): string | null {
      try {
        return localStorage.getItem(keyOf(id));
      } catch {
        return null;
      }
    },
    forget(id: string): void {
      try {
        localStorage.removeItem(keyOf(id));
      } catch {
        /* blocked */
      }
    },
    /** The stored value with those changes, or null when they do not make a valid one. */
    merge(stored: T, raw: string): T | null {
      try {
        const { changed, removed } = JSON.parse(raw) as { changed: object; removed: string[] };
        const merged = { ...stored, ...changed } as Record<string, unknown>;
        for (const key of removed) delete merged[key];
        return parse(merged);
      } catch {
        return null;
      }
    },
  };
}

const projects = createUnsaved<Project>("punto-unsaved:", (raw) => projectSchema.parse(raw));
export const keepUnsaved = projects.keep;
export const readUnsaved = projects.read;
export const forgetUnsaved = projects.forget;
/** The stored project with those changes, or null when they do not make a valid one. */
export const withUnsaved = projects.merge;
