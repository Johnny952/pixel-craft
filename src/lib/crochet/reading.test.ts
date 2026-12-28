import { describe, expect, it } from "vitest";
import { advance, buildLines, colOrigin, cornerFrom, describeRuns, floodFill, moveProgress, removeColor, rowOrigin, runs } from "./reading";
import { cellRatio } from "./stitches";
import type { Settings } from "./types";

const base = { cols: 3, rows: 2, reading: "zigzag" as const, start: "br" as const };

describe("reading order", () => {
  it("zigzag starting bottom-right goes right→left then left→right", () => {
    const L = buildLines(base, "row");
    expect(L.lines).toEqual([[5, 4, 3], [0, 1, 2]]);
  });
  it("linear keeps the same direction every row", () => {
    const L = buildLines({ ...base, reading: "linear", start: "bl" }, "row");
    expect(L.lines).toEqual([[3, 4, 5], [0, 1, 2]]);
  });
  it("stitch mode jumps the exact step across a row turn", () => {
    const L = buildLines(base, "row");
    const pos = advance(L, { mode: "stitch", step: 5, position: 0 }, 1);
    expect(L.order[pos]).toBe(2); // order 5,4,3,0,1,2 -> after 5 stitches, next is cell 2
  });
  it("row mode advances to the start of the next row", () => {
    const L = buildLines(base, "row");
    expect(advance(L, { mode: "row", step: 1, position: 1 }, 1)).toBe(3);
  });
  it("going back from the middle of a row returns to its start, then to the previous row", () => {
    const L = buildLines({ ...base, cols: 10, rows: 4 }, "row");
    const back = (position: number) => advance(L, { mode: "row", step: 1, position }, -1);
    expect(back(25)).toBe(20);
    expect(back(20)).toBe(10);
    expect(back(5)).toBe(0);
    expect(back(40)).toBe(30);
  });
  it("splits every start corner into row and column origins and back", () => {
    for (const c of ["br", "bl", "tr", "tl"] as const) expect(cornerFrom(rowOrigin(c), colOrigin(c))).toBe(c);
  });
  it("row origin decides whether row 1 is the bottom or the top one", () => {
    expect(buildLines({ ...base, start: cornerFrom("b", "l") }, "row").lines[0]).toEqual([3, 4, 5]);
    expect(buildLines({ ...base, start: cornerFrom("t", "l") }, "row").lines[0]).toEqual([0, 1, 2]);
  });
  it("column origin decides whether column 1 is the rightmost or the leftmost one", () => {
    expect(buildLines({ ...base, start: cornerFrom("t", "r") }, "col").lines[0]).toEqual([2, 5]);
    expect(buildLines({ ...base, start: cornerFrom("t", "l") }, "col").lines[0]).toEqual([0, 3]);
  });
});

describe("instructions & editing", () => {
  it("groups row colors with custom names", () => {
    const pal = [{ id: "a", hex: "#fff", name: "Blanco" }, { id: "b", hex: "#000", name: "Negro" }];
    expect(describeRuns(runs([0, 0, 1, 1, 0], [0, 1, 2, 3, 4]), pal)).toBe("2 Blanco, 2 Negro, 1 Blanco");
  });
  it("flood fill only changes connected cells", () => {
    expect(floodFill({ cols: 3, rows: 1, cells: [0, 0, 1] }, 0, 2)).toEqual([2, 2, 1]);
  });
  it("removing a color remaps and reindexes", () => {
    expect(removeColor([0, 1, 2], 1, 0)).toEqual([0, 0, 1]);
  });
  it("custom gauge sets cell ratio from stitches/rows per 10cm", () => {
    expect(cellRatio({ stitch: "custom", gaugeStitches: 20, gaugeRows: 10 } as Settings)).toBe(2);
    expect(cellRatio({ stitch: "dc" } as Settings)).toBe(2);
  });
});

describe("undoing advances", () => {
  const L = buildLines({ ...base, rows: 100 }, "row");
  const at = (position: number, trail?: number[]) => ({ mode: "row" as const, step: 1, position, trail });
  it("returns to the middle of the line where the advance started", () => {
    const next = moveProgress(L, at(4), 1);
    expect(next.position).toBe(6);
    expect(moveProgress(L, next, -1).position).toBe(4);
  });
  it("undoes several advances one by one and then goes line by line", () => {
    let p = moveProgress(L, moveProgress(L, at(4), 1), 1);
    const seen = [1, 2, 3, 4].map(() => (p = moveProgress(L, p, -1)).position);
    expect(seen).toEqual([6, 4, 3, 0]);
  });
  it("returns to the exact stitch after finishing the pattern", () => {
    const small = buildLines(base, "row");
    const done = moveProgress(small, at(4), 1);
    expect(done.position).toBe(6);
    expect(moveProgress(small, moveProgress(small, done, 1), -1).position).toBe(4);
  });
  it("ignores a trail that does not lead back", () => {
    expect(moveProgress(L, at(4, [200]), -1).position).toBe(3);
  });
  it("remembers a limited number of advances", () => {
    let p = at(0) as ReturnType<typeof moveProgress>;
    for (let i = 0; i < 80; i++) p = moveProgress(L, p, 1);
    expect(p.trail).toHaveLength(50);
    expect(p.trail?.at(-1)).toBe(237);
  });
});
