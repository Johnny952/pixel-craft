import { describe, expect, it } from "vitest";
import { expand } from "./expand";
import { circle, rect } from "./fixtures";
import { fabricSchema } from "./schema";
import type { Fabric, StitchId } from "./types";

function change(f: Fabric, round: number, position: number, stitch: StitchId): Fabric {
  f.rounds[round]!.changes[String(position)] = stitch;
  return f;
}
const places = (f: Fabric, round: number) => expand(f)[round]!.stitches.map((s) => s.place);

describe("expand", () => {
  it("builds fixtures the schema accepts", () => {
    expect(fabricSchema.safeParse(circle([["alto"], 12])).success).toBe(true);
    expect(fabricSchema.safeParse(rect(10, [["bajo"], 10])).success).toBe(true);
  });

  it("works the first round into the ring", () => {
    const [r] = expand(circle([["alto"], 12]));
    expect(r!.stitches).toHaveLength(12);
    expect(r!.stitches.every((s) => s.base === "ring" && s.place === null)).toBe(true);
    expect(r!.stitches.every((s) => !s.sameBase && s.skipped === 0)).toBe(true);
    expect(r).toMatchObject({ available: 0, leftover: 0 });
  });

  it("spreads increases evenly", () => {
    const r = expand(circle([["alto"], 12], [["alto"], 24]))[1]!;
    expect(r.stitches.slice(0, 4).map((s) => [s.place, s.sameBase])).toEqual([
      [0, false],
      [0, true],
      [1, false],
      [1, true],
    ]);
    expect(r.available).toBe(12);
  });

  it("centres each fan in its space", () => {
    const r = expand(circle([["alto"], 36], [["abanico"], 9]))[1]!;
    expect(r.stitches.map((s) => s.place)).toEqual([2, 6, 10, 14, 18, 22, 26, 30, 34]);
    expect(r.stitches.map((s) => s.skipped)).toEqual([2, 3, 3, 3, 3, 3, 3, 3, 3]);
    expect(r.leftover).toBe(1);
    expect(r.leaves).toHaveLength(45);
  });

  it("measures width with changes and height from the motif alone", () => {
    const f = change(circle([["alto", "cadena"], 12]), 0, 0, "abanico");
    f.stitchHeight = 125;
    change(f, 0, 2, "doble");
    const r = expand(f)[0]!;
    expect(r.width).toBe(28);
    expect(r.height).toBeCloseTo((12 / (2 * Math.PI)) * 1.25);
    expect(r.stitches.slice(0, 3).map((s) => [s.stitch, s.changed])).toEqual([
      ["abanico", true],
      ["cadena", false],
      ["doble", true],
    ]);
  });

  it("tells which stitch left each place", () => {
    const r = expand(circle([["v", "cadena"], 2]))[0]!;
    expect(r.leaves.slice(0, 5)).toEqual([
      { stitch: "alto", position: 0 },
      { stitch: "cadena", position: 0 },
      { stitch: "alto", position: 0 },
      { stitch: "cadena", position: 1 },
      { stitch: "alto", position: 2 },
    ]);
  });

  it("turns the work between rows", () => {
    const r = expand(rect(10, [["bajo"], 10], [["bajo"], 10]));
    expect(r[0]!.stitches[0]).toMatchObject({ base: "foundation", place: 9 });
    expect(r[1]!.stitches.map((s) => s.place)).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(r[1]!.stitches.every((s) => s.skipped === 0)).toBe(true);
  });

  it("works into the space made by chains", () => {
    const r = expand(
      circle([["alto", "cadena", "cadena"], 22], [["pina", "cadena", "alto", "cadena"], 17]),
    )[1]!;
    expect(r.stitches[0]).toMatchObject({ place: 0, base: "stitch" });
    expect(r.stitches[1]).toMatchObject({ place: null, base: "none" });
    expect(r.stitches[2]).toMatchObject({ place: 2, base: "arc", skipped: 0 });
    expect(r.stitches[4]).toMatchObject({ place: 4, base: "arc", skipped: 1 });
  });

  it("treats two places of one arc as the same base", () => {
    // Deja alto, cadena, cadena: los lugares 1 y 2 son un solo arco.
    const r = expand(circle([["alto", "cadena", "cadena"], 1], [["alto"], 3]))[1]!;
    expect(r.stitches.map((s) => [s.place, s.sameBase, s.skipped])).toEqual([
      [0, false, 0],
      [1, false, 0],
      [2, true, 0],
    ]);
  });

  it("does not count the rest of the last arc as left over", () => {
    const r = expand(circle([["alto", "cadena", "cadena", "cadena"], 1], [["alto"], 1]))[1]!;
    expect(r.stitches[0]).toMatchObject({ place: 2, base: "arc", skipped: 1 });
    expect(r.leftover).toBe(0);
  });

  it("does not leave over the end of an arc that wraps around the start of a round", () => {
    // Deja 2 cadenas, 3 altos, cadena: en círculo, los lugares 5, 0 y 1 son un solo arco.
    const motif: StitchId[] = ["cadena", "cadena", "alto", "alto", "alto", "cadena"];
    const r = expand(circle([motif, 1], [["alto"], 2]))[1]!;
    expect(r.stitches.map((s) => [s.place, s.base])).toEqual([
      [1, "arc"],
      [4, "stitch"],
    ]);
    expect(r.leftover).toBe(0);
  });

  it("joins the arc across the end of a round but not of a row", () => {
    // Deja cadena, alto, cadena: en círculo, los lugares 2 y 0 son un solo arco.
    const motif: StitchId[] = ["cadena", "alto", "cadena"];
    const round = expand(circle([motif, 1], [["alto"], 2]))[1]!;
    expect(round.stitches.map((s) => [s.place, s.sameBase])).toEqual([
      [0, false],
      [2, true],
    ]);
    const row = expand(rect(3, [motif, 1], [["alto"], 2]))[1]!;
    expect(row.stitches.map((s) => [s.place, s.sameBase])).toEqual([
      [2, false],
      [0, false],
    ]);
  });

  it("keeps every other place when one stitch changes", () => {
    const plain = circle([["alto"], 12], [["alto"], 24]);
    const changed = change(circle([["alto"], 12], [["alto"], 24]), 1, 5, "abanico");
    expect(places(changed, 1)).toEqual(places(plain, 1));
    expect(expand(changed)[1]!.leaves).toHaveLength(expand(plain)[1]!.leaves.length + 4);
  });

  it("puts a stitch that replaces a chain between its neighbours", () => {
    const f = change(circle([["alto"], 24], [["alto", "cadena"], 12]), 1, 1, "alto");
    expect(expand(f)[1]!.stitches[1]).toMatchObject({ place: 2, base: "stitch" });
  });

  it("wraps around a round that lacks a neighbour on one side", () => {
    const base = (): Fabric => circle([["alto"], 24], [["cadena", "alto", "cadena"], 1]);
    // Vecino en 12; el otro es 12 - 24 o 12 + 24.
    expect(places(change(base(), 1, 0, "alto"), 1)[0]).toBe(0);
    expect(places(change(base(), 1, 2, "alto"), 1)[2]).toBe(23);
    const f = circle([["alto"], 24], [["cadena", "alto", "alto"], 2]);
    // Vecinos en 21 - 24 y 3.
    expect(places(change(f, 1, 0, "alto"), 1)[0]).toBe(0);
  });

  it("uses the only neighbour at the edge of a row", () => {
    const base = (): Fabric => rect(10, [["cadena", "bajo", "cadena"], 1]);
    expect(places(change(base(), 0, 0, "bajo"), 0)[0]).toBe(4);
    expect(places(change(base(), 0, 2, "bajo"), 0)[2]).toBe(4);
  });

  it("takes the midpoint of a row in its own working order", () => {
    // Orden propio 2 y 7: el punto medio es 4, que girado es 9 - 4.
    const f = change(rect(10, [["bajo", "cadena"], 2]), 0, 1, "bajo");
    expect(places(f, 0)[1]).toBe(5);
  });

  it("counts the place of a stitch turned into a chain as skipped", () => {
    const f = change(circle([["alto"], 12], [["alto"], 12]), 1, 3, "cadena");
    const r = expand(f)[1]!;
    expect(r.stitches[3]).toMatchObject({ place: null, base: "none", skipped: 0 });
    expect(r.stitches[4]).toMatchObject({ place: 4, skipped: 1 });
  });

  it.each([
    [1, 60],
    [60, 1],
  ])("stays inside a base of %i with %i stitches", (foundation, repeats) => {
    const r = expand(rect(foundation, [["bajo"], repeats]))[0]!;
    expect(r.stitches.every((s) => s.place! >= 0 && s.place! < foundation)).toBe(true);
  });
});
