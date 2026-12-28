import { describe, expect, it } from "vitest";
import { problems, SCREENS, STEPS } from "./phone-check.mjs";

const clean = {
  page: { width: 360, height: 640, scrollWidth: 360, scrollHeight: 640 },
  targets: [],
  texts: [],
  fields: [],
};
const box = (name, x, y, width, height) => ({ name, x, y, width, height });

describe("problems", () => {
  it("accepts a screen with nothing wrong", () => {
    expect(problems(clean)).toEqual([]);
  });

  it("reports a page that scrolls", () => {
    expect(problems({ ...clean, page: { ...clean.page, scrollHeight: 700 } })).toEqual([
      "La página se desplaza: 700 de 640 px de alto",
    ]);
    expect(problems({ ...clean, page: { ...clean.page, scrollWidth: 400 } })).toEqual([
      "La página se desplaza: 400 de 360 px de ancho",
    ]);
  });

  it("reports small and overlapping targets", () => {
    expect(problems({ ...clean, targets: [box("Girar", 0, 0, 43, 44)] })).toEqual([
      "«Girar» mide 43×44",
    ]);
    expect(
      problems({ ...clean, targets: [box("A", 0, 0, 44, 44), box("B", 40, 0, 44, 44)] }),
    ).toEqual(["«A» y «B» se superponen"]);
    expect(
      problems({ ...clean, targets: [box("A", 0, 0, 44, 44), box("B", 44, 0, 44, 44)] }),
    ).toEqual([]);
  });

  it("compares only what a scrolling box lets through", () => {
    const hidden = { ...box("A", 0, 0, 44, 88), shown: box("A", 0, 0, 44, 44) };
    expect(problems({ ...clean, targets: [hidden, box("B", 0, 44, 44, 44)] })).toEqual([]);
  });

  it("reports small text and small fields", () => {
    expect(problems({ ...clean, texts: [{ name: "Vuelta", size: 13 }] })).toEqual([
      "«Vuelta» tiene texto de 13 px",
    ]);
    expect(problems({ ...clean, fields: [{ name: "Nombre", size: 14 }] })).toEqual([
      "El campo «Nombre» tiene texto de 14 px",
    ]);
  });
});

describe("the measured screens and steps", () => {
  it("uses the phone sizes", () => {
    expect(SCREENS).toEqual([
      [360, 560],
      [360, 640],
      [390, 844],
      [844, 390],
    ]);
  });

  it("starts with the five current screens, not yet required to pass", () => {
    expect(STEPS.map((step) => [step.path, step.pending])).toEqual([
      ["/", true],
      ["/?phase=1", true],
      ["/?phase=2", true],
      ["/tejidos", true],
      ["/tejidos?etapa=1", true],
    ]);
  });
});
