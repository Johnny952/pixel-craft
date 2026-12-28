import type { Lines } from "./reading";
import type { AdvanceMode, LineNote, LineNotes, Settings } from "./types";

export const MAX_NOTE = 500;

/** Names a line by its place in the pattern, so its note survives a change of working order. */
export function lineKey(s: Pick<Settings, "reading" | "start">, mode: AdvanceMode, line: number[]): string {
  const falling = s.start === "br" || s.start === "tl";
  const kind = mode === "col" ? "c" : s.reading !== "diagonal" ? "f" : falling ? "d" : "e";
  return kind + line.reduce((min, i) => Math.min(min, i), Infinity);
}

/** Changes the text or the mark of a line; lines left with neither are forgotten. */
export function setLineNote(notes: LineNotes | undefined, key: string, patch: LineNote): LineNotes | undefined {
  const { [key]: previous, ...rest } = notes ?? {};
  const { text, marked } = { ...previous, ...patch };
  const note: LineNote = { ...(text?.trim() ? { text } : {}), ...(marked ? { marked } : {}) };
  const next = Object.keys(note).length ? { ...rest, [key]: note } : rest;
  return Object.keys(next).length ? next : undefined;
}

/** Lines of the current reading that have a note or a mark, in working order. */
export function notedLines(notes: LineNotes | undefined, s: Pick<Settings, "reading" | "start">, mode: AdvanceMode, L: Lines) {
  if (!notes) return [];
  return L.lines.flatMap((cells, line) => {
    const note = notes[lineKey(s, mode, cells)];
    return note ? [{ line, note }] : [];
  });
}
