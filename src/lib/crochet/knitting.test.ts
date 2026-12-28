import { describe, expect, it } from "vitest";
import { defaultProject } from "./defaults";
import { expand } from "./fabric/expand";
import { circle, DOILY, rect } from "./fabric/fixtures";
import type { Fabric } from "./fabric/types";
import { fabricWarnings } from "./fabric/warnings";
import { fabricKnitting, imageKnitting, knittingPercent } from "./knitting";
import { lineKey } from "./line-notes";
import type { Progress, Project } from "./types";

const red = { id: "r", hex: "#cc0000", name: "Rojo" };
const white = { id: "w", hex: "#ffffff", name: "Blanco" };

/** 3 × 2, ida y vuelta desde abajo a la derecha: la fila 1 se lee 5, 4, 3. */
function image(progress: Partial<Progress> = {}, patch: Partial<Project> = {}): Project {
  const p = defaultProject();
  return {
    ...p,
    palette: [red, white],
    pattern: { cols: 3, rows: 2, cells: [0, 0, 0, 0, 0, 1] },
    progress: { mode: "row", step: 2, position: 0, ...progress },
    ...patch,
  };
}

const view = (f: Fabric) => {
  const expanded = expand(f);
  return fabricKnitting(f, expanded, fabricWarnings(f, expanded));
};

const color = ({ hex, name }: typeof red, count: number) => ({ kind: "color", hex, name, count });

describe("knittingPercent", () => {
  it("solo dice 100 al terminar", () => {
    expect(knittingPercent(29, 100)).toBe(29);
    expect(knittingPercent(999, 1000)).toBe(99);
    expect(knittingPercent(1000, 1000)).toBe(100);
    expect(knittingPercent(0, 0)).toBe(0);
  });
});

describe("imageKnitting", () => {
  it("imagen: una fila con dos colores", () => {
    expect(imageKnitting(image())).toEqual({
      label: "Fila 1 de 2",
      before: "←",
      instruction: [color(white, 1), color(red, 2)],
      percent: 0,
      finished: false,
    });
  });

  it("flecha: en ida y vuelta, las filas alternan", () => {
    expect(imageKnitting(image()).before).toBe("←");
    expect(imageKnitting(image({ position: 3 })).before).toBe("→");
  });

  it("flecha: una línea de un punto no tiene dirección", () => {
    const v = imageKnitting(image({}, { pattern: { cols: 1, rows: 1, cells: [0] } }));
    expect(v).not.toHaveProperty("before");
  });

  it("flecha: terminado no la muestra", () => {
    expect(imageKnitting(image({ position: 6 }))).not.toHaveProperty("before");
  });

  it("imagen: en modo grupo, solo el bloque actual", () => {
    const v = imageKnitting(image({ mode: "stitch", step: 2, position: 2 }));
    // El bloque cruza de la fila 1 (celda 3) a la fila 2 (celda 0).
    expect(v.instruction).toEqual([color(red, 2)]);
    expect(v.label).toBe("Fila 1 de 2");
    expect(v.percent).toBe(33);
  });

  it("nombra la lectura: columna o diagonal", () => {
    expect(imageKnitting(image({ mode: "col" })).label).toBe("Columna 1 de 3");
    const p = image();
    p.settings = { ...p.settings, reading: "diagonal" };
    expect(imageKnitting(p).label).toBe("Diagonal 1 de 4");
  });

  it("dice «Vacío» donde no hay color", () => {
    const v = imageKnitting(image({}, { pattern: { cols: 1, rows: 1, cells: [-1] } }));
    expect(v.instruction).toEqual([{ kind: "color", hex: "transparent", name: "Vacío", count: 1 }]);
  });

  it("muestra la nota o la marca de la línea", () => {
    const p = image();
    const key = lineKey(p.settings, "row", [5, 4, 3]);
    const noted = (note: { text?: string; marked?: boolean }) =>
      imageKnitting({ ...p, lineNotes: { [key]: note } }).notice;
    expect(noted({ text: "cambiar hilo" })).toEqual({ kind: "note", text: "cambiar hilo" });
    expect(noted({ marked: true })).toEqual({ kind: "note", text: "Marcada" });
  });

  it("terminado: finished true, percent 100", () => {
    const p = image({ position: 6 });
    const key = lineKey(p.settings, "row", [0, 1, 2]);
    expect(imageKnitting({ ...p, lineNotes: { [key]: { text: "fin" } } })).toEqual({
      label: "¡Lo hiciste!",
      instruction: [{ kind: "text", text: "Cada punto cuenta. Tu tejido está completo." }],
      percent: 100,
      finished: true,
    });
  });
});

describe("fabricKnitting", () => {
  const doily = circle(...DOILY);
  const at = (f: Fabric, round: number, done = 0, mode = f.progress.mode): Fabric => ({
    ...f,
    progress: { mode, round, done },
  });

  it("tejido: label «Vuelta 2 de 11»", () => {
    expect(view(at(doily, 1)).label).toBe("Vuelta 2 de 11");
    expect(view(rect(10, [["bajo"], 10])).label).toBe("Fila 1 de 1");
  });

  it("tejido por vuelta: inicio y cierre van en before y after", () => {
    const v = view(doily);
    expect(v.before).toBe(
      "Haz un anillo mágico · 3 cadenas para subir (cuentan como el primer alto)",
    );
    expect(v.instruction).toEqual([{ kind: "text", text: "Vuelta 1: 12 altos" }]);
    expect(v.after).toBe("Cierra con punto raso en la 3.ª cadena de subir");
  });

  it("punto a punto no repite el inicio ni el cierre", () => {
    const v = view(at(doily, 0, 0, "stitch"));
    expect(v.instruction).toEqual([{ kind: "text", text: "Haz un anillo mágico" }]);
    expect(v).not.toHaveProperty("before");
    expect(v).not.toHaveProperty("after");
  });

  it("cuenta los puntos hechos, redondeando hacia abajo", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    expect(view(at(f, 1)).percent).toBe(33);
  });

  it("avisa de la vuelta, con «fila» en un rectángulo", () => {
    expect(view(circle([["alto"], 36])).notice).toEqual({
      kind: "warning",
      text: expect.stringMatching(/^Se ondula: sobra \d+ %$/),
    });
    // 31 sobre 30: no calzan parejo, pero el ancho sigue plano; es el único aviso.
    const flat = rect(30, [["bajo"], 30], [["bajo"], 31]);
    expect(view(at(flat, 1)).notice).toEqual({
      kind: "warning",
      text: "Las 31 repeticiones no calzan parejo con los 30 puntos de la fila anterior",
    });
  });

  it("la nota gana al aviso", () => {
    const f: Fabric = { ...circle([["alto"], 36]), lineNotes: { v1: { text: "ojo" } } };
    expect(view(f).notice).toEqual({ kind: "note", text: "ojo" });
  });

  it("terminado: finished true, percent 100", () => {
    const f: Fabric = { ...circle([["alto"], 36]), lineNotes: { v1: { text: "ojo" } } };
    expect(view(at(f, 1))).toEqual({
      label: "Vuelta 1 de 1",
      instruction: [{ kind: "text", text: "¡Tejido terminado!" }],
      percent: 100,
      finished: true,
    });
  });
});
