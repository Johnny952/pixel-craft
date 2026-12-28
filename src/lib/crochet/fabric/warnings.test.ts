import { describe, expect, it } from "vitest";
import { expand } from "./expand";
import { circle, DOILY, rect } from "./fixtures";
import type { StitchId } from "./types";
import { fabricWarnings, suggestRepeats, warningText, widthRatio } from "./warnings";

/** Una sola fila de `bajos` puntos sobre una base de 100 cadenas. */
const widthWarnings = (bajos: number) => fabricWarnings(rect(100, [["bajo"], bajos]))[0]!;
const zones = (f: ReturnType<typeof circle>, round: number) =>
  fabricWarnings(f)[round]!.filter((w) => w.kind === "zone");

describe("width warnings", () => {
  it("keeps the sample doily within 8 % and flags only the repeats of rounds 6 and 7", () => {
    const f = circle(...DOILY),
      e = expand(f);
    const ratios = e.map((_, i) => widthRatio(f, e, i));
    expect(Math.max(...ratios.map(Math.abs))).toBeCloseTo(0.074, 3);
    expect(fabricWarnings(f).map((w) => w.map((x) => x.kind))).toEqual([
      [],
      [],
      [],
      [],
      [],
      ["repeats"],
      ["repeats"],
      [],
      [],
      [],
      [],
    ]);
  });

  it.each([
    ["alto", 12],
    ["bajo", 6],
  ] as const)("accepts ten flat rounds of %s", (stitch, by) => {
    const f = circle(
      ...Array.from({ length: 10 }, (_, i): [StitchId[], number] => [[stitch], by * (i + 1)]),
    );
    expect(fabricWarnings(f).flat()).toEqual([]);
  });

  it("accepts a plain blanket", () => {
    const rows = Array.from({ length: 20 }, (): [StitchId[], number] => [["alto"], 30]);
    expect(fabricWarnings(rect(30, ...rows)).flat()).toEqual([]);
  });

  it.each([92, 108])("accepts %i stitches on 100 chains", (bajos) => {
    expect(widthWarnings(bajos)).toEqual([]);
  });

  it.each([
    [109, "mild"],
    [115, "mild"],
    [116, "strong"],
    [84, "strong"],
  ])("warns about %i stitches on 100 chains as %s", (bajos, level) => {
    const [w, ...rest] = widthWarnings(bajos);
    expect(rest).toEqual([]);
    expect(w).toMatchObject({ kind: "width", level });
    expect(w!.kind === "width" && w!.ratio).toBeCloseTo(bajos / 100 - 1);
  });

  it("asks for more width when the stitches are taller", () => {
    const f = circle([["alto"], 12], [["alto"], 24], [["alto"], 36]);
    f.stitchHeight = 125;
    const e = expand(f);
    for (const [i] of e.entries()) expect(widthRatio(f, e, i)).toBeCloseTo(-0.2);
    expect(fabricWarnings(f, e).map((w) => w.map((x) => x.kind))).toEqual([
      ["width"],
      ["width"],
      ["width"],
    ]);
  });
});

describe("zone warnings", () => {
  it("flags the zone around a fan", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    f.rounds[1]!.changes = { "5": "abanico" };
    const zone = fabricWarnings(f)[1]!.find((w) => w.kind === "zone");
    expect(zone).toMatchObject({ level: "strong", position: 5 });
    expect(zone!.kind === "zone" && zone!.ratio).toBeCloseTo(4 / 9);
  });

  it("warns once for each change", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    f.rounds[1]!.changes = { "5": "puff", "6": "puff" };
    expect(zones(f, 1)).toMatchObject([
      { level: "mild", position: 5 },
      { level: "mild", position: 6 },
    ]);
  });

  it("flags a zone that got narrower", () => {
    const f = circle([["alto"], 36], [["abanico"], 9]);
    f.rounds[1]!.changes = { "4": "alto" };
    const [zone] = zones(f, 1);
    expect(zone).toMatchObject({ level: "mild", position: 4 });
    expect(zone!.kind === "zone" && zone!.ratio).toBeCloseTo(-4 / 45);
  });

  it.each([
    [8, 0],
    [9, 1],
  ])("in a round of %i stitches gives %i zone warnings", (size, count) => {
    const f = circle([["alto"], size]);
    f.rounds[0]!.changes = { "2": "abanico" };
    expect(zones(f, 0)).toHaveLength(count);
  });

  it("goes around the joint of a circle but not past the edge of a row", () => {
    const round = circle([["alto"], 24]);
    const row = rect(24, [["alto"], 24]);
    round.rounds[0]!.changes = row.rounds[0]!.changes = { "0": "abanico" };
    const ratio = (f: typeof round) => {
      const [zone] = zones(f, 0);
      return zone?.kind === "zone" ? zone.ratio : undefined;
    };
    expect(ratio(round)).toBeCloseTo(4 / 9);
    expect(ratio(row)).toBeCloseTo(4 / 5);
  });
});

describe("warningText", () => {
  it.each([
    [{ kind: "width", level: "mild", ratio: 0.11 }, "Se ondula: sobra 11 %"],
    [{ kind: "width", level: "mild", ratio: -0.09 }, "Se ahueca: falta 9 %"],
    [
      { kind: "zone", level: "strong", ratio: 4 / 9, position: 5 },
      "En esta zona se ondula: sobra 44 %",
    ],
    [
      { kind: "zone", level: "strong", ratio: -0.2, position: 5 },
      "En esta zona se ahueca: falta 20 %",
    ],
    [
      { kind: "repeats", repeats: 22, available: 54 },
      "Las 22 repeticiones no calzan parejo con los 54 puntos de la vuelta anterior",
    ],
  ] as const)("describes %o", (warning, text) => {
    expect(warningText(warning)).toBe(text);
  });
});

describe("suggestRepeats", () => {
  it("prefers a count that fits over a flatter one", () => {
    expect(suggestRepeats(circle(...DOILY), 3, ["abanico"])).toBe(9); // 10 es más plana, pero no calza
    expect(suggestRepeats(circle(...DOILY), 5, ["alto", "cadena", "cadena"])).toBe(22); // ninguna calza
  });

  it("takes the closest count when none is flat", () => {
    const motif = Array.from({ length: 24 }, (): StitchId => "alto");
    expect(suggestRepeats(circle([["alto"], 12]), 0, motif)).toBe(1);
  });

  it("can suggest a round that does not exist yet", () => {
    expect(suggestRepeats(circle([["alto"], 12]), 1, ["alto"])).toBe(24);
  });

  it("ignores the changes of the round it replaces", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    f.rounds[1]!.changes = { "5": "abanico" };
    expect(suggestRepeats(f, 1, ["alto"])).toBe(24);
  });
});
