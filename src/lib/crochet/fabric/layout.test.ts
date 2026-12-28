import { describe, expect, it } from "vitest";
import { canvasScale } from "@/components/crochet/fabric/paint";
import { newFabric, sampleDoily } from "./edit";
import { expand } from "./expand";
import { circle, rect } from "./fixtures";
import { finishedSize, layoutFabric, stitchAt, type Layout, type StitchBox } from "./layout";
import type { Fabric } from "./types";

const layoutOf = (f: Fabric) => layoutFabric(f, expand(f));
const size = (f: Fabric) => finishedSize(f, expand(f));
const box = (l: Layout, round: number, position: number): StitchBox => {
  const found = l.boxes.find((b) => b.round === round && b.position === position);
  if (!found) throw new Error(`No hay punto ${round}/${position}`);
  return found;
};
const middle = (b: StitchBox): [number, number] => [
  (b.foot[0] + b.head[0]) / 2,
  (b.foot[1] + b.head[1]) / 2,
];

describe("finishedSize", () => {
  it("measures the doily", () => expect(size(sampleDoily())).toBe("≈ 18 cm de diámetro"));
  it("measures a blanket", () =>
    // 30 bajos × 0,5 cm; 20 filas × 6/2π × 0,5 cm
    expect(
      size(newFabric({ shape: "rectangle", stitch: "bajo", rounds: 20, foundation: 30 })),
    ).toBe("≈ 15 × 10 cm"));
});

describe("layoutFabric", () => {
  it("starts at the top and goes counterclockwise", () => {
    const l = layoutOf(circle([["alto"], 12]));
    const centre = l.width / 2;
    expect(box(l, 0, 0).head[1]).toBeLessThan(centre);
    expect(box(l, 0, 0).head[0]).toBeLessThan(centre);
    expect(box(l, 0, 3).head[0]).toBeLessThan(centre - 1);
    expect(box(l, 0, 9).head[0]).toBeGreaterThan(centre + 1);
  });

  it("draws the hole without counting it", () => {
    const l = layoutOf(circle([["alto"], 12]));
    expect(l.bands[0]!.inner).toBe(0.12);
    expect(l.bands[0]!.outer).toBeCloseTo(0.12 + 12 / (2 * Math.PI));
  });

  it("gives each stitch an arc in proportion to its width", () => {
    const l = layoutOf(circle([["alto"], 12], [["abanico", "alto"], 4]));
    expect(box(l, 1, 0).width / box(l, 1, 1).width).toBeCloseTo(5);
  });

  it("works row 0 from the right and row 1 from the left", () => {
    const l = layoutOf(rect(6, [["alto"], 6], [["alto"], 6]));
    expect(box(l, 0, 0).foot[0]).toBeGreaterThan(l.width / 2);
    expect(box(l, 1, 0).foot[0]).toBeLessThan(l.width / 2);
    expect(box(l, 0, 0).foot[1]).toBeGreaterThan(box(l, 1, 0).foot[1]);
  });

  it("puts the foot on what the anchor left, not under the stitch", () => {
    const l = layoutOf(circle([["alto"], 6], [["alto"], 12]));
    // Dos por punto: comparten el pie, que es la cabeza del punto de abajo.
    expect(box(l, 1, 0).foot).toEqual(box(l, 1, 1).foot);
    expect(box(l, 1, 0).foot[0]).toBeCloseTo(box(l, 0, 0).head[0]);
    expect(box(l, 1, 0).foot[1]).toBeCloseTo(box(l, 0, 0).head[1]);
  });

  it("anchors on each part of a stitch that leaves several", () => {
    const l = layoutOf(rect(5, [["abanico"], 1], [["alto"], 5]));
    const feet = [0, 1, 2, 3, 4].map((p) => box(l, 1, p).foot[0]);
    // La fila 1 va de izquierda a derecha y cada alto toma uno de los cinco del abanico.
    feet.forEach((x, p) => expect(x).toBeCloseTo(box(l, 1, p).head[0]));
    expect(new Set(feet).size).toBe(5);
  });
});

describe("stitchAt", () => {
  const MIXED = circle(
    [["alto"], 12],
    [["alto", "cadena"], 12],
    [["cadena", "alto", "cadena", "cadena"], 9],
    [["cadena", "v", "puff"], 9],
  );
  it("finds every stitch by its middle", () => {
    for (const f of [
      sampleDoily(),
      newFabric({ shape: "rectangle", stitch: "alto", rounds: 4, foundation: 12 }),
      MIXED,
      rect(12, [["cadena", "alto", "cadena"], 4], [["alto", "cadena"], 6]),
    ]) {
      const l = layoutOf(f);
      for (const b of l.boxes)
        expect(stitchAt(l, ...middle(b))).toEqual({ round: b.round, position: b.position });
    }
  });

  it("finds nothing outside the fabric or in the hole", () => {
    const doily = layoutOf(sampleDoily());
    expect(stitchAt(doily, doily.width / 2, doily.height / 2)).toBeNull();
    expect(stitchAt(doily, 0, 0)).toBeNull();
    expect(stitchAt(doily, doily.width / 2, 0)).toBeNull();
    const blanket = layoutOf(rect(6, [["alto"], 6]));
    const [x, y] = middle(box(blanket, 0, 2));
    expect(stitchAt(blanket, x, y)).not.toBeNull();
    expect(stitchAt(blanket, x, 0)).toBeNull();
    expect(stitchAt(blanket, x, blanket.height)).toBeNull();
    expect(stitchAt(blanket, 0, y)).toBeNull();
    expect(stitchAt(blanket, blanket.width, y)).toBeNull();
  });
});

it("never makes a canvas browsers refuse", () => {
  const f = newFabric({ shape: "circle", stitch: "bajo", rounds: 57, foundation: 1 }); // 9.918 puntos
  const l = layoutOf(f);
  expect(l.boxes.length).toBe(9918);
  expect(Math.max(l.width, l.height) * canvasScale(l, 400, 3, 8)).toBeLessThanOrEqual(4096);
});
