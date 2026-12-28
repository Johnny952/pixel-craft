import { describe, expect, it } from "vitest";
import { defaultProject } from "./defaults";
import { chartSheets, patternDocument, pdfFileName, SYMBOLS } from "./pattern-pdf";
import type { Project } from "./types";

function project(cols: number, rows: number, cells: number[], patch: Partial<Project["settings"]> = {}): Project {
  const p = defaultProject();
  return {
    ...p, name: "Mi patrón",
    settings: { ...p.settings, cols, rows, stitch: "c2c", start: "br", reading: "zigzag", ...patch },
    palette: [{ id: "a", hex: "#ffffff", name: "Crema" }, { id: "b", hex: "#000000", name: "Añil" }],
    pattern: { cols, rows, cells }, progress: { mode: "row", step: 1, position: 0 },
  };
}
/** Text drawn on each page, decoded back from the PDF operators. */
const texts = (p: Project) => patternDocument(p).pages.map((page) =>
  [...page.content.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => (m[1] ?? "").replace(/\\(.)/g, "$1")));
const small = () => project(3, 2, [0, 0, 1, 1, 1, -1]);

describe("pattern document", () => {
  it("opens with the name, stitch, size and yarns with their symbol and count", () => {
    const cover = texts(small())[0]?.join("|") ?? "";
    for (const part of ["Mi patrón", "C2C diagonal", "3 × 2", "A|Crema", "B|Añil", "2 puntos", "3 puntos", "Vacío", "~5 × 3,3 cm", "~1 m", "Lana aproximada", "10 % de margen"]) expect(cover).toContain(part);
  });
  it("draws one symbol per filled cell in the chart", () => {
    const chart = texts(small())[1] ?? [];
    expect(chart.filter((t) => t === "A")).toHaveLength(2);
    expect(chart.filter((t) => t === "B")).toHaveLength(3);
  });
  it("writes the lines in working order, from the start corner and alternating", () => {
    const written = texts(small()).at(-1)?.join(" ") ?? "";
    expect(written).toContain("Fila 1, hacia la izquierda: 1 vacío, 2 B");
    expect(written).toContain("Fila 2, hacia la derecha: 2 A, 1 B");
  });
  it("writes columns when the project is worked by column", () => {
    const p = small();
    const written = texts({ ...p, progress: { ...p.progress, mode: "col" } }).at(-1)?.join(" ") ?? "";
    expect(written).toContain("Columna 1, hacia arriba: 1 vacío, 1 B");
  });
  it("describes the pattern as it was compiled, not the settings changed since", () => {
    const p = small();
    if (p.pattern) p.pattern.madeFor = { stitch: "dc", cols: 3, rows: 2, gaugeStitches: 10, gaugeRows: 10 };
    expect(texts(p)[0]?.join("|")).toContain("Punto Alto");
  });
  it("numbers every page and has a readable title when the name cannot be drawn", () => {
    const pages = texts({ ...small(), name: "🌸" });
    pages.forEach((t, i) => expect(t.join("|")).toContain(`Página ${i + 1} de ${pages.length}`));
    expect(pages[0]?.[0]).toBe("Patrón de crochet");
  });
  it("names a yarn whose name cannot be drawn by its position", () => {
    const p = small();
    p.palette = [{ id: "a", hex: "#ffffff", name: "🌸" }, ...p.palette.slice(1)];
    expect(texts(p)[0]?.join("|")).toContain("A|Hilo 1");
  });
  it("has a distinct symbol for the largest palette", () => {
    expect(new Set(SYMBOLS).size).toBe(32);
  });
});

describe("chart sheets", () => {
  it("covers each cell exactly once and stays inside the page", () => {
    for (const [cols, rows, ratio] of [[1, 1, 1], [60, 60, 1.15], [131, 77, 2], [400, 3, 0.5], [3, 400, 1], [90, 40, 1000], [800, 800, 1]] as const) {
      const { sheets, cellW, cellH, width, height } = chartSheets(cols, rows, ratio);
      const seen = new Uint8Array(cols * rows);
      for (const s of sheets) {
        expect(s.cols * cellW).toBeLessThan(width);
        expect(s.rows * cellH).toBeLessThan(height);
        for (let r = s.row; r < s.row + s.rows; r++) for (let c = s.col; c < s.col + s.cols; c++) seen[r * cols + c]!++;
      }
      expect(seen.every((n) => n === 1)).toBe(true);
      expect(Math.min(cellW, cellH)).toBeGreaterThanOrEqual(8);
    }
  });
  it("turns the page for a wide pattern that then fits in one sheet", () => {
    const wide = chartSheets(75, 40, 1);
    expect(wide.sheets).toHaveLength(1);
    expect(wide.width).toBeGreaterThan(wide.height);
  });
});

it("keeps accents in the file name and removes what a file system rejects", () => {
  expect(pdfFileName("Tulipán / año 2")).toBe("Tulipán_año_2.pdf");
  expect(pdfFileName("///")).toBe("patron.pdf");
});
