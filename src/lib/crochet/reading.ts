import type { AdvanceMode, Corner, Pattern, PaletteColor, Progress, Settings } from "./types";

export interface Lines { lines: number[][]; order: number[]; starts: number[]; lineOf: Int32Array }

export type RowOrigin = "b" | "t";
export type ColOrigin = "r" | "l";
/** The start corner fixes where row 1 and column 1 are; each side can be changed on its own. */
export const rowOrigin = (start: Corner): RowOrigin => (start === "bl" || start === "br" ? "b" : "t");
export const colOrigin = (start: Corner): ColOrigin => (start === "bl" || start === "tl" ? "l" : "r");
export const cornerFrom = (row: RowOrigin, col: ColOrigin): Corner => `${row}${col}`;

/** Build the working sequence of cells (index r*cols+c, r=0 top) according to reading settings. */
export function buildLines(s: Pick<Settings, "cols" | "rows" | "reading" | "start">, mode: AdvanceMode): Lines {
  const { cols, rows, reading, start } = s;
  const fromBottom = start[0] === "b", fromLeft = start[1] === "l";
  const rowAt = (i: number) => (fromBottom ? rows - 1 - i : i);
  const colAt = (i: number) => (fromLeft ? i : cols - 1 - i);
  const lines: number[][] = [];
  if (reading === "diagonal" && mode !== "col") {
    for (let d = 0; d <= rows + cols - 2; d++) {
      const line: number[] = [];
      for (let dr = Math.min(d, rows - 1); dr >= 0; dr--) {
        const dc = d - dr;
        if (dc >= cols) continue;
        line.push(rowAt(dr) * cols + colAt(dc));
      }
      if (d % 2 === 1) line.reverse();
      lines.push(line);
    }
  } else if (mode === "col") {
    for (let i = 0; i < cols; i++) {
      const c = colAt(i);
      const line: number[] = [];
      for (let j = 0; j < rows; j++) line.push(rowAt(j) * cols + c);
      if (reading !== "linear" && i % 2 === 1) line.reverse();
      lines.push(line);
    }
  } else {
    for (let i = 0; i < rows; i++) {
      const r = rowAt(i);
      const line: number[] = [];
      for (let j = 0; j < cols; j++) line.push(r * cols + colAt(j));
      if (reading === "zigzag" && i % 2 === 1) line.reverse();
      lines.push(line);
    }
  }
  const order: number[] = [], starts: number[] = [];
  const lineOf = new Int32Array(rows * cols);
  lines.forEach((l, li) => { starts.push(order.length); for (const c of l) { lineOf[c] = li; order.push(c); } });
  return { lines, order, starts, lineOf };
}

export function lineIndexAt(L: Lines, pos: number) {
  let lo = 0, hi = L.starts.length - 1;
  const p = Math.min(pos, L.order.length - 1);
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if ((L.starts[m] ?? 0) <= p) lo = m; else hi = m - 1; }
  return lo;
}

export function advance(L: Lines, p: Progress, dir: 1 | -1): number {
  const total = L.order.length;
  if (p.mode === "stitch") return Math.max(0, Math.min(total, p.position + dir * Math.max(1, p.step)));
  const li = lineIndexAt(L, p.position);
  if (p.position >= total) return dir < 0 ? (L.starts[L.starts.length - 1] ?? 0) : total;
  const lineStart = L.starts[li] ?? 0;
  if (dir < 0 && p.position > lineStart) return lineStart;
  const next = li + dir;
  if (next < 0) return 0;
  if (next >= L.lines.length) return total;
  return L.starts[next] ?? 0;
}

/** How many advances can be undone exactly; older ones are undone line by line. */
export const MAX_TRAIL = 50;

/** Going back undoes the last advance exactly; with none left to undo, it goes back by line or step. */
export function moveProgress(L: Lines, p: Progress, dir: 1 | -1): Progress {
  const trail = p.trail ?? [];
  if (dir < 0) {
    const from = trail.at(-1);
    if (from !== undefined && from < p.position) return { ...p, position: from, trail: trail.slice(0, -1) };
    return { ...p, position: advance(L, p, dir), trail: undefined };
  }
  const position = advance(L, p, dir);
  return position === p.position ? p : { ...p, position, trail: [...trail, p.position].slice(-MAX_TRAIL) };
}

/** Arrow for the way a line is worked on the chart; a single stitch has no direction. */
export function lineDirection(line: number[], cols: number): string {
  const first = line[0] ?? 0, last = line.at(-1) ?? first;
  const dx = Math.sign((last % cols) - (first % cols));
  const dy = Math.sign(Math.floor(last / cols) - Math.floor(first / cols));
  return [["↖", "↑", "↗"], ["←", "•", "→"], ["↙", "↓", "↘"]][dy + 1]?.[dx + 1] ?? "•";
}

/** Cells of the current working block. */
export function currentBlock(L: Lines, p: Progress): number[] {
  if (p.position >= L.order.length) return [];
  if (p.mode === "stitch") return L.order.slice(p.position, p.position + Math.max(1, p.step));
  return L.lines[lineIndexAt(L, p.position)] ?? [];
}

export interface Run { color: number; count: number }
export function runs(cells: number[], indices: number[]): Run[] {
  const out: Run[] = [];
  for (const i of indices) {
    const c = cells[i] ?? -1;
    const last = out.at(-1);
    if (last?.color === c) last.count++;
    else out.push({ color: c, count: 1 });
  }
  return out;
}

export function describeRuns(rs: Run[], palette: PaletteColor[]) {
  return rs.map((r) => `${r.count} ${r.color < 0 ? "Vacío" : palette[r.color]?.name ?? "?"}`).join(", ");
}

export function colorCounts(pattern: Pattern, n: number) {
  const counts = new Array<number>(n).fill(0);
  for (const c of pattern.cells) if (c >= 0 && c < n) counts[c] = (counts[c] ?? 0) + 1;
  return counts;
}

/* ---------- Pattern editing ---------- */
export function floodFill(p: Pattern, start: number, color: number): number[] {
  const cells = p.cells.slice();
  const target = cells[start];
  if (target === color) return cells;
  const stack = [start];
  while (stack.length) {
    const i = stack.pop();
    if (i === undefined) break;
    if (cells[i] !== target) continue;
    cells[i] = color;
    const r = Math.floor(i / p.cols), c = i % p.cols;
    if (c > 0) stack.push(i - 1);
    if (c < p.cols - 1) stack.push(i + 1);
    if (r > 0) stack.push(i - p.cols);
    if (r < p.rows - 1) stack.push(i + p.cols);
  }
  return cells;
}

/** The cells a finger crosses going from one point to another, both measured in cells. */
export function lineCells({ cols, rows }: Pick<Pattern, "cols" | "rows">, from: { x: number; y: number }, to: { x: number; y: number }): number[] {
  // Half a cell at a time, so a fast stroke leaves no gaps.
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) * 2));
  const cells = new Set<number>();
  for (let i = 0; i <= steps; i++) {
    const x = Math.floor(from.x + ((to.x - from.x) * i) / steps);
    const y = Math.floor(from.y + ((to.y - from.y) * i) / steps);
    if (x >= 0 && x < cols && y >= 0 && y < rows) cells.add(y * cols + x);
  }
  return [...cells];
}

/** Remove palette index `idx`, remapping its cells to `into` (index in the old palette), and shifting higher indices. */
export function removeColor(cells: number[], idx: number, into: number): number[] {
  return cells.map((c) => {
    let v = c === idx ? into : c;
    if (v > idx) v--;
    return v;
  });
}
