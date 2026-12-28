import { colorDist, type RGB } from "./color";
import type { Pattern } from "./types";

/**
 * Recolours groups of up to `max` stitches with the colour that surrounds them most.
 * Stitches touching at a corner belong together, so thin diagonal lines survive. Empty cells stay as they are.
 */
export function cleanStrays({ cols, rows, cells: original }: Pick<Pattern, "cols" | "rows" | "cells">, palette: RGB[], max: number): number[] {
  const cells = original.slice();
  const around = (i: number) => {
    const r = Math.floor(i / cols), c = i % cols, out: number[] = [];
    for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++)
      for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) if (y !== r || x !== c) out.push(y * cols + x);
    return out;
  };
  /** The group a stitch belongs to and its contacts by colour, or null if it is larger than `size`. */
  const smallGroup = (start: number, color: number, size: number) => {
    const group = [start], contacts = new Map<number, number>();
    for (let k = 0; k < group.length; k++) {
      for (const n of around(group[k] ?? start)) {
        const other = cells[n] ?? -1;
        if (other !== color) { if (other >= 0) contacts.set(other, (contacts.get(other) ?? 0) + 1); }
        else if (!group.includes(n)) { if (group.length === size) return null; group.push(n); }
      }
    }
    return { group, contacts };
  };
  const distance = (a: number, b: number) => {
    const from = palette[a], to = palette[b];
    return from && to ? colorDist(from, to) : Infinity;
  };
  // Smallest first, so specks join their surroundings before larger groups are judged.
  for (let size = 1; size <= max; size++) {
    // Each change merges a group into a neighbour, so there are fewer groups every time and this ends.
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < cells.length; i++) {
        const color = cells[i] ?? -1;
        if (color < 0) continue;
        const found = smallGroup(i, color, size);
        if (!found?.contacts.size) continue;
        const [best] = [...found.contacts].sort((a, b) => b[1] - a[1] || distance(color, a[0]) - distance(color, b[0]) || a[0] - b[0])[0] ?? [color];
        for (const j of found.group) cells[j] = best;
        changed = true;
      }
    }
  }
  return cells;
}
