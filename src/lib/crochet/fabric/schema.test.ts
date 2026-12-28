import { describe, expect, it } from "vitest";
import { defaultProject } from "../defaults";
import { fabricSchema, hasAnchored } from "./schema";
import type { Fabric, Round, StitchId } from "./types";

const round = (patch: Partial<Round> = {}): Round => ({
  id: "a1",
  motif: ["alto"],
  repeats: 12,
  changes: {},
  ...patch,
});
const circle = (patch: Partial<Fabric> = {}): Fabric => ({
  kind: "tejido",
  version: 1,
  name: "Tapete",
  shape: "circle",
  color: "#f2e8d5",
  gaugeCm: 0.5,
  stitchHeight: 100,
  foundation: 0,
  rounds: [round()],
  progress: { mode: "round", round: 0, done: 0 },
  ...patch,
});
const accepts = (value: unknown) => fabricSchema.safeParse(value).success;
const acceptsRound = (patch: Partial<Round>) => accepts(circle({ rounds: [round(patch)] }));

describe("fabric schema", () => {
  it("accepts a circle with one round of 12 double crochets", () => {
    expect(fabricSchema.parse(circle())).toEqual(circle());
  });

  it("keeps notes by round id and the time worked", () => {
    const f = circle({ lineNotes: { a1: { text: "Ojo", marked: true } }, workedSeconds: 90 });
    expect(fabricSchema.parse(f)).toEqual(f);
  });

  it("allows 1 to 60 rounds", () => {
    const rounds = (n: number) => circle({ rounds: Array.from({ length: n }, () => round()) });
    expect(accepts(rounds(60))).toBe(true);
    expect(accepts(rounds(61))).toBe(false);
    expect(accepts(rounds(0))).toBe(false);
  });

  it("limits the motif to 24 stitches with at least one anchored", () => {
    expect(acceptsRound({ motif: Array<StitchId>(24).fill("alto") })).toBe(true);
    expect(acceptsRound({ motif: Array<StitchId>(25).fill("alto") })).toBe(false);
    expect(acceptsRound({ motif: ["cadena"] })).toBe(false);
    expect(acceptsRound({ motif: [] })).toBe(false);
  });

  it("needs a whole positive number of repeats", () => {
    expect(acceptsRound({ repeats: 0 })).toBe(false);
    expect(acceptsRound({ repeats: 1.5 })).toBe(false);
  });

  it("allows 10,000 stitches in the whole fabric", () => {
    const two = (a: number, b: number) =>
      circle({ rounds: [round({ repeats: a }), round({ repeats: b })] });
    expect(accepts(two(5000, 5000))).toBe(true);
    expect(accepts(two(5000, 5001))).toBe(false);
    expect(acceptsRound({ repeats: 1e12 })).toBe(false);
  });

  it.each([1e12, 1e8, Infinity])("rejects an empty motif repeated %s times", (repeats) => {
    expect(acceptsRound({ motif: [], repeats })).toBe(false);
  });

  it("does not let negative repeats hide a huge round from the total", () => {
    const rounds = [round({ repeats: 1e10 }), round({ repeats: -1e10 })];
    expect(accepts(circle({ rounds }))).toBe(false);
  });

  it("rejects a bad colour, stitch height or gauge", () => {
    expect(accepts(circle({ color: "rojo" }))).toBe(false);
    expect(accepts(circle({ stitchHeight: 80 }))).toBe(true);
    expect(accepts(circle({ stitchHeight: 125 }))).toBe(true);
    expect(accepts(circle({ stitchHeight: 79 }))).toBe(false);
    expect(accepts(circle({ stitchHeight: 126 }))).toBe(false);
    expect(accepts(circle({ gaugeCm: 0 }))).toBe(false);
  });

  it("needs a foundation chain only in rectangles", () => {
    expect(accepts(circle({ shape: "rectangle", foundation: 30 }))).toBe(true);
    expect(accepts(circle({ shape: "rectangle", foundation: 0 }))).toBe(false);
  });

  it("only takes changes at positions of the round", () => {
    expect(acceptsRound({ changes: { "11": "abanico" } })).toBe(true);
    for (const key of ["12", "-1", "01", "1.5", "x"])
      expect(acceptsRound({ changes: { [key]: "abanico" } })).toBe(false);
  });

  it("rejects changes that leave a round with nothing anchored", () => {
    const pair = { motif: ["alto", "cadena"] as StitchId[], repeats: 1 };
    expect(acceptsRound({ ...pair, changes: { "0": "cadena" } })).toBe(false);
    expect(acceptsRound({ ...pair, changes: { "0": "cadena", "1": "bajo" } })).toBe(true);
  });

  it("rejects a grid project", () => {
    expect(accepts(defaultProject())).toBe(false);
  });

  it("brings progress past the last round back to finished", () => {
    const f = circle({ progress: { mode: "stitch", round: 9, done: 40 } });
    expect(fabricSchema.parse(f).progress).toEqual({ mode: "stitch", round: 1, done: 0 });
  });

  it("keeps progress inside a round", () => {
    const progress = { mode: "group", round: 0, done: 3 } as const;
    expect(fabricSchema.parse(circle({ progress })).progress).toEqual(progress);
  });
});

describe("hasAnchored", () => {
  it("is false only when every stitch is a chain", () => {
    expect(hasAnchored([])).toBe(false);
    expect(hasAnchored(["cadena", "cadena"])).toBe(false);
    expect(hasAnchored(["cadena", "raso"])).toBe(true);
  });
});
