import { describe, expect, it } from "vitest";
import { STITCH_IDS } from "@/lib/crochet/fabric/catalogue";
import { expand } from "@/lib/crochet/fabric/expand";
import { circle, rect } from "@/lib/crochet/fabric/fixtures";
import { layoutFabric } from "@/lib/crochet/fabric/layout";
import type { Fabric, StitchId } from "@/lib/crochet/fabric/types";
import { fabricWarnings, type Warning } from "@/lib/crochet/fabric/warnings";
import { fakeContext } from "./fake-context";
import { canvasScale, PARTS, paintFabric } from "./paint";

function paint(f: Fabric, warnings?: Warning[][], scale = 40) {
  const e = expand(f);
  const fake = fakeContext();
  paintFabric(fake.ctx, f, layoutFabric(f, e), warnings ?? fabricWarnings(f, e), scale);
  return fake.calls;
}
const count = (calls: { name: string }[], name: string) =>
  calls.filter((c) => c.name === name).length;

describe("PARTS", () => {
  const posts = (id: StitchId) => PARTS[id].posts.length;
  const wraps = (id: StitchId) => PARTS[id].posts.map((p) => p.wraps);
  it("gives each stitch its posts and wraps", () => {
    expect(posts("cadena")).toBe(0);
    expect(wraps("medio")).toEqual([1]);
    expect(wraps("alto")).toEqual([1]);
    expect(wraps("doble")).toEqual([2]);
    expect(posts("v")).toBe(2);
    expect(posts("abanico")).toBe(5);
    expect(PARTS.abanico.closed).toBe(false);
    expect(PARTS.picot.loops).toBe(3);
    expect(PARTS.puff).toMatchObject({ loops: 5, closed: true });
    expect(posts("pina")).toBe(5);
    expect(PARTS.pina.closed).toBe(true);
    expect(PARTS.pina.posts.some((p) => p.bow !== 0)).toBe(true);
  });
});

describe("canvasScale", () => {
  const l = { width: 10, height: 5, boxes: [], bands: [] };
  it("follows the size on screen, its density and the zoom", () => {
    expect(canvasScale(l, 400, 2, 1)).toBeCloseTo(80);
    expect(canvasScale(l, 400, 2, 3)).toBeCloseTo(240);
  });
  it("is limited by the longest side", () => {
    expect(canvasScale({ ...l, height: 40 }, 400, 3, 8) * 40).toBeLessThanOrEqual(4096);
  });
});

describe("paintFabric", () => {
  it.each(STITCH_IDS)("paints %s with real coordinates", (id) => {
    for (const f of [
      circle([["alto"], 12], [[id, "alto"], 8]),
      rect(8, [["alto", id], 4], [["alto", id], 4]),
    ]) {
      const calls = paint(f);
      expect(count(calls, "stroke")).toBeGreaterThan(0);
      const numbers = calls.flatMap((c) => c.args.filter((a) => typeof a === "number"));
      expect(numbers.length).toBeGreaterThan(100);
      expect(numbers.filter((n) => !Number.isFinite(n))).toEqual([]);
    }
  });

  it("marks the twist of the yarn only when there is room to see it", () => {
    const f = circle([["alto"], 12]);
    expect(count(paint(f, [[]], 60), "stroke")).toBeGreaterThan(count(paint(f, [[]], 6), "stroke"));
  });

  it("takes its tones from the yarn", () => {
    const styles = (color: string) =>
      new Set(paint({ ...circle([["alto"], 12]), color }, [[]]).flatMap((c) => c.style ?? []));
    expect(styles("#aa3355")).not.toEqual(styles("#3355aa"));
  });

  it("shades a round that ruffles or cups, and only those", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    const gradients = (w: Warning[]) => {
      const calls = paint(f, [[], w]);
      return {
        waves: count(calls, "createConicGradient"),
        rings: count(calls, "createRadialGradient"),
      };
    };
    expect(gradients([])).toEqual({ waves: 0, rings: 0 });
    expect(gradients([{ kind: "repeats", repeats: 5, available: 12 }])).toEqual({
      waves: 0,
      rings: 0,
    });
    expect(gradients([{ kind: "width", level: "strong", ratio: 0.3 }])).toEqual({
      waves: 1,
      rings: 0,
    });
    expect(gradients([{ kind: "width", level: "mild", ratio: -0.1 }])).toEqual({
      waves: 0,
      rings: 1,
    });
    expect(gradients([{ kind: "zone", level: "mild", ratio: 0.1, position: 0 }]).waves).toBe(1);
  });

  it("joins the zones that overlap instead of darkening them twice", () => {
    const zones = (positions: number[]): Warning[] =>
      positions.map((position) => ({ kind: "zone", level: "mild", ratio: 0.1, position }));
    const waves = (f: Fabric, positions: number[]) =>
      count(
        paint(f, [[], zones(positions)]),
        f.shape === "circle" ? "createConicGradient" : "createLinearGradient",
      );
    const round = circle([["alto"], 40], [["alto"], 40]);
    expect(waves(round, [10, 11, 12])).toBe(1);
    expect(waves(round, [39, 0])).toBe(1); // a los dos lados del inicio
    expect(waves(round, [5, 25])).toBe(2);
    const row = rect(40, [["alto"], 40], [["alto"], 40]);
    expect(waves(row, [10, 11, 12])).toBe(1);
    expect(waves(row, [39, 0])).toBe(2); // una fila no se cierra
  });

  it("shades rows too, with real coordinates", () => {
    for (const ratio of [0.3, -0.3]) {
      const warnings: Warning[][] = [
        [{ kind: "width", level: "strong", ratio }],
        [{ kind: "zone", level: "mild", ratio, position: 0 }],
      ];
      const calls = paint(rect(12, [["alto"], 12], [["alto"], 12]), warnings);
      expect(calls.some((c) => c.name.startsWith("create"))).toBe(true);
      const numbers = calls.flatMap((c) => c.args.filter((a) => typeof a === "number"));
      expect(numbers.every(Number.isFinite)).toBe(true);
    }
  });
});
