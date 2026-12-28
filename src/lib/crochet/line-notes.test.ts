import { describe, expect, it } from "vitest";
import { lineKey, notedLines, setLineNote } from "./line-notes";
import { buildLines } from "./reading";
import type { AdvanceMode, Corner, Settings } from "./types";

const settings = (start: Corner, reading: Settings["reading"] = "zigzag") => ({ cols: 3, rows: 2, start, reading });
const keys = (start: Corner, mode: AdvanceMode, reading?: Settings["reading"]) => {
  const s = settings(start, reading);
  return buildLines(s, mode).lines.map((l) => lineKey(s, mode, l));
};

describe("line notes", () => {
  it("a row or a column keeps its note when the working order changes", () => {
    expect(keys("tl", "row")).toEqual(["f0", "f3"]);
    expect(keys("br", "row")).toEqual(["f3", "f0"]);
    expect(keys("bl", "stitch")).toEqual(["f3", "f0"]);
    expect(keys("tl", "col")).toEqual(["c0", "c1", "c2"]);
    expect(keys("br", "col")).toEqual(["c2", "c1", "c0"]);
  });
  it("rows, columns and both diagonals never share a note", () => {
    const all = [...keys("tl", "row"), ...keys("tl", "col"), ...keys("tl", "row", "diagonal"), ...keys("tr", "row", "diagonal")];
    expect(new Set(all).size).toBe(all.length);
  });
  it("opposite corners read the same diagonals", () => {
    expect(keys("br", "row", "diagonal").reverse()).toEqual(keys("tl", "row", "diagonal"));
    expect(keys("bl", "row", "diagonal").reverse()).toEqual(keys("tr", "row", "diagonal"));
  });
  it("changes the text and the mark on their own", () => {
    const text = setLineNote(undefined, "f0", { text: "Aumento" });
    expect(text).toEqual({ f0: { text: "Aumento" } });
    expect(setLineNote(text, "f0", { marked: true })).toEqual({ f0: { text: "Aumento", marked: true } });
  });
  it("forgets a line with neither text nor mark", () => {
    expect(setLineNote({ f0: { text: "a" }, f3: { marked: true } }, "f0", { text: "  " })).toEqual({ f3: { marked: true } });
    expect(setLineNote({ f3: { marked: true } }, "f3", { marked: false })).toBeUndefined();
  });
  it("lists the lines of the current reading in working order", () => {
    const s = settings("br"), L = buildLines(s, "row");
    const notes = { f0: { text: "a" }, f3: { marked: true }, c1: { text: "columna" } };
    expect(notedLines(notes, s, "row", L)).toEqual([{ line: 0, note: { marked: true } }, { line: 1, note: { text: "a" } }]);
    expect(notedLines(undefined, s, "row", L)).toEqual([]);
  });
});
