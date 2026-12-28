import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { patternImage } from "@/lib/crochet/pattern-image";
import type { Project } from "@/lib/crochet/types";
import { drawPattern, patternPng } from "./pattern-png";

afterEach(() => { vi.restoreAllMocks(); });
const project = (over: Partial<Project> = {}): Project => ({
  ...defaultProject(), name: "Flor 🌸", palette: [{ id: "a", hex: "#ff0000", name: "Rojo" }, { id: "b", hex: "#000080", name: "Azul" }],
  pattern: { cols: 3, rows: 1, cells: [0, 1, -1] }, ...over,
});
/** Records what is drawn, with the colour in use. jsdom has no canvas. */
function recorder() {
  const rects: { color: string; x: number; y: number; w: number; h: number }[] = [], texts: { color: string; text: string }[] = [];
  const ctx = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "", textBaseline: "",
    fillRect(x: number, y: number, w: number, h: number) { rects.push({ color: this.fillStyle, x, y, w, h }); },
    fillText(text: string) { texts.push({ color: this.fillStyle, text }); },
    measureText: (text: string) => ({ width: text.length * 8 }),
    strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, rects, texts };
}

describe("drawPattern", () => {
  it("paints each stitch in its yarn colour over a white background", () => {
    const p = project(), image = patternImage(p), { ctx, rects } = recorder();
    drawPattern(ctx, p, image);
    const [x0 = 0, x1 = 0, x2 = 0] = image.xs, [y0 = 0, y1 = 0] = image.ys;
    expect(rects[0]).toEqual({ color: "#ffffff", x: 0, y: 0, w: image.width, h: image.height });
    expect(rects).toContainEqual({ color: "#ff0000", x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    expect(rects).toContainEqual({ color: "#000080", x: x1, y: y0, w: x2 - x1, h: y1 - y0 });
  });
  it("writes the full name and a readable symbol on every stitch and yarn", () => {
    const p = project(), { ctx, texts } = recorder();
    drawPattern(ctx, p, patternImage(p));
    expect(texts.map((t) => t.text)).toContain("Flor 🌸");
    expect(texts.filter((t) => t.text === "A")).toHaveLength(2);
    expect(texts.filter((t) => t.text === "B").map((t) => t.color)).toEqual(["#ffffff", "#ffffff"]);
  });
  it("shortens a name that does not fit", () => {
    const p = project({ name: "x".repeat(400) }), { ctx, texts } = recorder();
    drawPattern(ctx, p, patternImage(p));
    expect(texts.some((t) => /^x+…$/.test(t.text))).toBe(true);
  });
});

describe("patternPng", () => {
  it("fails when the browser cannot create the image", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(recorder().ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(null));
    await expect(patternPng(project())).rejects.toThrow();
  });
});
