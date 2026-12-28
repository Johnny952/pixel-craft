/** Numbers written every so many lines, so that they never touch. Number 1 is always written. */
export const labelStep = (cell: number, needed: number) =>
  [1, 5, 10, 20, 50].find((s) => (s === 1 ? 1 : s - 1) * cell >= needed) ?? 100;

export interface RulerLabel { line: number; number: number; at: number }

/** Line numbers inside a view of a pattern that starts at `offset` and has lines `cell` pixels thick. */
export function rulerLabels({ count, numberOf, offset, cell, view, needed, current }: {
  count: number; numberOf: (line: number) => number; offset: number; cell: number; view: number; needed: number;
  current?: number | undefined;
}): RulerLabel[] {
  if (!(cell > 0)) return [];
  const step = labelStep(cell, needed), middle = (line: number) => offset + (line + 0.5) * cell;
  const inView = (line: number) => line >= 0 && line < count && middle(line) >= 0 && middle(line) <= view;
  const shown = current !== undefined && inView(current) ? current : null;
  const labels: RulerLabel[] = [];
  for (let line = Math.max(0, Math.floor(-offset / cell)); line < count && middle(line) <= view; line++) {
    if (!inView(line)) continue;
    const number = numberOf(line);
    const regular = number === 1 || number % step === 0;
    const free = shown === null || Math.abs(line - shown) * cell >= needed;
    if (line === shown || (regular && free)) labels.push({ line, number, at: middle(line) });
  }
  return labels;
}
