import { describe, expect, it } from "vitest";
import { encodeText, pdfBytes, textWidth, wrapText } from "./pdf-writer";

const latin1 = (b: Uint8Array) => Array.from(b, (n) => String.fromCharCode(n)).join("");

describe("pdf writer", () => {
  it("writes every object at the offset its table declares", async () => {
    const file = latin1(await pdfBytes({ title: "Tulipán", pages: [{ width: 100, height: 200, content: "0 0 m" }, { width: 200, height: 100, content: "" }], images: [] }));
    expect(file.startsWith("%PDF-1.")).toBe(true);
    expect(file).toContain("/Count 2");
    const start = Number(/startxref\n(\d+)/.exec(file)?.[1]);
    expect(file.slice(start, start + 4)).toBe("xref");
    const offsets = [...file.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    expect(offsets.length).toBeGreaterThan(5);
    offsets.forEach((at, i) => expect(file.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });
  it("declares the real length of each stream", async () => {
    const file = latin1(await pdfBytes({ title: "a", pages: [{ width: 9, height: 9, content: "q Q ".repeat(500) }], images: [{ width: 2, height: 1, colors: ["#ff0000", "#00ff00"], pixels: [0, 1] }] }));
    const streams = [...file.matchAll(/\/Length (\d+)[^\n]*>>\nstream\n/g)];
    expect(streams).toHaveLength(2);
    for (const s of streams) expect(file.slice(s.index + s[0].length + Number(s[1])).startsWith("\nendstream")).toBe(true);
  });
  it("keeps Spanish text, escapes delimiters and drops what the font cannot draw", () => {
    expect(encodeText("Año (1) \\")).toBe("A\xf1o \\(1\\) \\\\");
    expect(encodeText("a – b…")).toBe("a \x96 b\x85");
    expect(encodeText("Rosa 🌸\n")).toBe("Rosa ");
    expect(encodeText("n\u0303")).toBe("\xf1");
  });
  it("wraps words to the width and splits a word that does not fit", () => {
    const lines = wrapText("uno dos tres " + "x".repeat(60), 10, 60);
    expect(lines.join("").replace(/ /g, "")).toBe("unodostres" + "x".repeat(60));
    for (const l of lines) expect(textWidth(l, 10)).toBeLessThanOrEqual(60);
  });
});
