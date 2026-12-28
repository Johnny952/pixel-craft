import { describe, expect, it } from "vitest";
import type { RGB } from "./color";
import { cleanStrays } from "./stray";

const palette: RGB[] = [[255, 255, 255], [0, 0, 0], [240, 240, 240], [255, 0, 0]];
/** Draws a pattern with one digit per stitch and "." for empty. */
const pattern = (...lines: string[]) => ({
  cols: lines[0]?.length ?? 0, rows: lines.length,
  cells: lines.join("").split("").map((c) => (c === "." ? -1 : Number(c))),
});
const clean = (max: number, ...lines: string[]) => {
  const p = pattern(...lines);
  const cells = cleanStrays(p, palette, max);
  return lines.map((_, r) => cells.slice(r * p.cols, (r + 1) * p.cols).map((c) => (c < 0 ? "." : c)).join(""));
};

describe("cleanStrays", () => {
  it("gives a lone stitch the colour around it, also at the edges", () => {
    expect(clean(1, "1000", "0010", "0000", "0001")).toEqual(["0000", "0000", "0000", "0000"]);
  });
  it("only cleans groups up to the chosen size", () => {
    const lines = ["110000", "000000", "000111"];
    expect(clean(1, ...lines)).toEqual(lines);
    expect(clean(2, ...lines)).toEqual(["000000", "000000", "000111"]);
  });
  it("keeps thin diagonal lines, whose stitches touch at the corners", () => {
    const lines = ["1000", "0100", "0010", "0001"];
    expect(clean(3, ...lines)).toEqual(lines);
  });
  it("uses the colour that surrounds the group most", () => {
    expect(clean(1, "0000", "0300", "1111")).toEqual(["0000", "0000", "1111"]);
  });
  it("breaks a tie with the most similar colour", () => {
    expect(clean(1, "11200")).toEqual(["11000"]);
  });
  it("leaves no strays when different ones are side by side", () => {
    expect(clean(1, "00000", "01300", "00000")).toEqual(["00000", "00000", "00000"]);
  });
  it("neither fills empty cells nor empties stitches", () => {
    const lines = ["00000", "0.000", "000..", "000.1"];
    expect(clean(1, "...", ".1.", "...")).toEqual(["...", ".1.", "..."]);
    expect(clean(4, ...lines)[1]).toBe("0.000");
    expect(clean(4, ...lines)[3]?.[3]).toBe(".");
  });
  it("does not modify the pattern it receives", () => {
    const p = pattern("000", "010", "000");
    cleanStrays(p, palette, 1);
    expect(p.cells[4]).toBe(1);
  });
});
