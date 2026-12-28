import { describe, expect, it } from "vitest";
import { advance, buildLines, describeRuns, floodFill, removeColor, runs } from "./reading";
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
