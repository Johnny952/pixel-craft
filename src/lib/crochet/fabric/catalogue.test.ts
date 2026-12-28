import { describe, expect, it } from "vitest";
import { STITCHES, STITCH_IDS } from "./catalogue";
import type { StitchId } from "./types";

describe("stitch table", () => {
  it("matches the table in the design", () => {
    const row = (id: StitchId) => {
      const s = STITCHES[id];
      return [
        s.width,
        s.anchored,
        s.leaves.length,
        Math.round(s.height * 2 * Math.PI * 10) / 10,
        s.startChains,
      ];
    };
    expect(row("bajo")).toEqual([1, true, 1, 6, 1]);
    expect(row("medio")).toEqual([1, true, 1, 8, 2]);
    expect(row("alto")).toEqual([1, true, 1, 12, 3]);
    expect(row("doble")).toEqual([1, true, 1, 18, 4]);
    expect(row("v")).toEqual([3, true, 3, 12, 3]);
    expect(row("abanico")).toEqual([5, true, 5, 12, 3]);
    expect(row("picot")).toEqual([1, true, 1, 6, 1]);
    expect(row("puff")).toEqual([1.5, true, 1, 12, 3]);
    expect(row("pina")).toEqual([1.7, true, 1, 12, 3]);
    expect(STITCHES.cadena).toMatchObject({ width: 1, anchored: false, height: 0.35 });
    expect(STITCHES.raso).toMatchObject({ width: 1, anchored: true, height: 0.3, startChains: 0 });
  });

  it("says what each stitch leaves for the next round", () => {
    expect(STITCHES.v.leaves).toEqual(["alto", "cadena", "alto"]);
    expect(STITCHES.abanico.leaves).toEqual(["alto", "alto", "alto", "alto", "alto"]);
    for (const id of STITCH_IDS.filter((id) => id !== "v" && id !== "abanico"))
      expect(STITCHES[id].leaves).toEqual([id]);
  });

  it("lists every stitch once, with its names", () => {
    expect(STITCH_IDS).toEqual([
      "cadena",
      "raso",
      "bajo",
      "medio",
      "alto",
      "doble",
      "v",
      "abanico",
      "picot",
      "puff",
      "pina",
    ]);
    expect(STITCHES.bajo.synonyms).toContain("medio punto");
    expect(STITCHES.alto).toMatchObject({ name: "alto", plural: "altos" });
  });
});
