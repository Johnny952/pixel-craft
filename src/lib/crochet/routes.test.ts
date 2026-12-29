import { describe, expect, it } from "vitest";
import {
  FABRIC_STEPS,
  IMAGE_STEPS,
  fabricStep,
  imageStep,
  oldFabricLink,
  oldImageLink,
  workLink,
} from "./routes";
import type { Work } from "./works";

const w: Work = { mode: "image", id: "a", name: "Manta", updated: 1 };

describe("pasos", () => {
  it("tienen los nombres de cada modo", () => {
    expect(IMAGE_STEPS).toEqual(["foto", "medidas", "colores", "retoques", "tejer"]);
    expect(FABRIC_STEPS).toEqual(["inicio", "vueltas", "medida", "tejer"]);
  });
  it("aceptan los válidos y reemplazan los demás", () => {
    expect(IMAGE_STEPS.map(imageStep)).toEqual([...IMAGE_STEPS]);
    expect(FABRIC_STEPS.map(fabricStep)).toEqual([...FABRIC_STEPS]);
    expect(["vueltas", "", undefined, 1].map(imageStep)).toEqual(["foto", "foto", "foto", "foto"]);
    expect(["foto", "", undefined, 1].map(fabricStep)).toEqual([
      "vueltas",
      "vueltas",
      "vueltas",
      "vueltas",
    ]);
  });
});

describe("workLink", () => {
  it("con avance abre Tejer; sin avance, el último paso", () => {
    expect(workLink({ ...w, mode: "fabric", started: true, step: "medida" }).search.paso).toBe(
      "tejer",
    );
    expect(workLink({ ...w, mode: "fabric", started: false, step: "medida" }).search.paso).toBe(
      "medida",
    );
    expect(workLink({ ...w, mode: "image", started: false, step: "xx" }).search.paso).toBe("foto");
  });
  it("lleva a la ruta de cada modo", () => {
    expect(workLink({ ...w, started: true })).toEqual({ to: "/imagen", search: { paso: "tejer" } });
    expect(workLink({ ...w, mode: "fabric", step: "inicio" })).toEqual({
      to: "/tejidos",
      search: { paso: "inicio" },
    });
  });
  it("un guardado sin avance ni paso abre el paso inicial", () => {
    expect(workLink(w).search.paso).toBe("foto");
    expect(workLink({ ...w, mode: "fabric" }).search.paso).toBe("vueltas");
  });
});

describe("enlaces viejos", () => {
  const invalid = [
    -1,
    7,
    "x",
    "",
    " ",
    "01",
    "1.0",
    null,
    undefined,
    true,
    false,
    [],
    [1],
    {},
    NaN,
  ];

  it("oldImageLink", () => {
    expect([0, 1, 2, 7, "x"].map(oldImageLink)).toEqual(["foto", "colores", "tejer", null, null]);
    expect(["0", "1", "2"].map(oldImageLink)).toEqual(["foto", "colores", "tejer"]);
    expect(invalid.map(oldImageLink)).toEqual(invalid.map(() => null));
  });
  it("oldFabricLink", () => {
    expect([0, 1, "0", "1"].map(oldFabricLink)).toEqual(["vueltas", "tejer", "vueltas", "tejer"]);
    expect([2, "2", ...invalid].map(oldFabricLink)).toEqual([2, "2", ...invalid].map(() => null));
  });
});
