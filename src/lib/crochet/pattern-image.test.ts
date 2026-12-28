import { describe, expect, it } from "vitest";
import { defaultProject } from "./defaults";
import { MAX_AREA, MAX_SIDE, patternImage } from "./pattern-image";
import type { Project } from "./types";

const project = (cols: number, rows: number, cells?: number[], over: Partial<Project> = {}): Project => ({
  ...defaultProject(), name: "Flor",
  palette: [{ id: "a", hex: "#ffffff", name: "Crema" }, { id: "b", hex: "#112233", name: "Azul" }],
  pattern: { cols, rows, cells: cells ?? Array.from({ length: cols * rows }, (_, i) => i % 2) }, ...over,
});
const start = (corner: Project["settings"]["start"]) => ({ settings: { ...defaultProject().settings, start: corner } });
const texts = (labels: { text: string }[]) => labels.map((l) => l.text);

describe("patternImage", () => {
  it("needs a pattern", () => {
    expect(() => patternImage({ ...project(1, 1), pattern: null })).toThrow();
  });
  it.each([[1, 1], [60, 60], [800, 800], [800, 1], [1, 800], [300, 500]])("stays within what phones can draw: %i × %i", (cols, rows) => {
    const image = patternImage(project(cols, rows));
    expect(Math.max(image.width, image.height)).toBeLessThanOrEqual(MAX_SIDE);
    expect(image.width * image.height).toBeLessThanOrEqual(MAX_AREA);
    expect(image.xs).toHaveLength(cols + 1);
    expect(image.ys).toHaveLength(rows + 1);
    // Every stitch is visible and the chart does not leave the image.
    expect(image.xs.every((x, i) => i === 0 || x > (image.xs[i - 1] ?? 0))).toBe(true);
    expect(image.ys.every((y, i) => i === 0 || y > (image.ys[i - 1] ?? 0))).toBe(true);
    expect(image.xs[0]).toBeGreaterThan(0);
    expect(image.xs[cols]).toBeLessThan(image.width);
    expect(image.ys[rows]).toBeLessThan(image.height);
  });
  it("draws symbols only where they can be read, and says so when they are missing", () => {
    expect(patternImage(project(100, 100))).toMatchObject({ symbols: true, note: "" });
    const big = patternImage(project(800, 800));
    expect(big.symbols).toBe(false);
    expect(big.note).toContain("PDF");
  });
  it("numbers rows and columns from the starting corner", () => {
    const br = patternImage(project(3, 2, undefined, start("br")));
    expect(texts(br.rowLabels)).toEqual(["2", "1"]);
    expect(texts(br.colLabels)).toEqual(["3", "2", "1"]);
    const tl = patternImage(project(3, 2, undefined, start("tl")));
    expect(texts(tl.rowLabels)).toEqual(["1", "2"]);
    expect(texts(tl.colLabels)).toEqual(["1", "2", "3"]);
  });
  it("skips numbers that would overlap", () => {
    const { rowLabels, axis } = patternImage(project(800, 800));
    const at = rowLabels.map((l) => l.at).sort((a, b) => a - b);
    expect(at.length).toBeGreaterThan(5);
    at.forEach((y, i) => { if (i) expect(y - (at[i - 1] ?? 0)).toBeGreaterThanOrEqual(axis); });
  });
  it("puts a heavy line every ten, counted from the starting corner", () => {
    const heavy = (corner: "bl" | "br") => patternImage(project(25, 1, undefined, start(corner))).heavyCols;
    expect(heavy("bl")).toEqual([0, 10, 20, 25]);
    expect(heavy("br")).toEqual([0, 5, 15, 25]);
  });
  it("lists the yarns used, with their stitches, and the empty cells", () => {
    const { legend } = patternImage(project(3, 1, [1, 1, 9]));
    expect(legend.map(({ yarn, name, amount }) => ({ yarn, name, amount }))).toEqual([
      { yarn: 1, name: "Azul", amount: "2 puntos · 100 % · ~1 m" }, { yarn: -1, name: "Vacío", amount: "1 punto" },
    ]);
  });
  it("keeps every yarn of a large palette inside the image", () => {
    const palette = Array.from({ length: 32 }, (_, i) => ({ id: `${i}`, hex: "#abcdef", name: "" }));
    const image = patternImage(project(32, 1, Array.from({ length: 32 }, (_, i) => i), { palette }));
    expect(image.legend).toHaveLength(32);
    expect(image.legend[4]?.name).toBe("Hilo 5");
    for (const item of image.legend) {
      expect(item.x + image.legendWidth).toBeLessThanOrEqual(image.width);
      expect(item.y + image.unit).toBeLessThan(image.height);
    }
  });
  it("uses the stitch the pattern was compiled with", () => {
    const base = project(4, 4);
    const madeFor = { ...base.settings, stitch: "dc" as const };
    const image = patternImage({ ...base, pattern: { ...base.pattern!, madeFor } });
    expect(image.subtitle).toBe("Punto Alto (1:2) · 4 × 4 (columnas × filas) · 16 puntos · ~2,5 × 5 cm");
  });
});
