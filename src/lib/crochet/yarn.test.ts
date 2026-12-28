import { describe, expect, it } from "vitest";
import { compilationInputs } from "./compilation-result";
import { defaultProject } from "./defaults";
import { projectSchema } from "./project-schema";
import type { Project, Settings, StitchId } from "./types";
import { finishedSize, sampleOf, settingsSize, sizeLabel, withSample, yarnEstimate } from "./yarn";

const settings = (stitch: StitchId, patch: Partial<Settings> = {}): Settings =>
  ({ ...defaultProject().settings, stitch, cols: 60, rows: 60, ...patch });
const project = (stitch: StitchId, cells: number[], cols: number, patch: Partial<Settings> = {}): Project => ({
  ...defaultProject(), layers: [], settings: settings(stitch, patch),
  palette: [{ id: "a", hex: "#ffffff", name: "Blanco" }, { id: "b", hex: "#ff0000", name: "Rojo" }],
  pattern: { cols, rows: cells.length / cols, cells },
});
const fill = (count: number, yarn = 0) => Array<number>(count).fill(yarn);

describe("finished size", () => {
  it.each([
    ["sc", "38 × 43 cm"], // 64 stitches at 17 per 10 cm, 1.15 times taller than wide
    ["c2c", "107 × 107 cm"], // 6 blocks per 10 cm
    ["filet", "107 × 107 cm"], // 6 meshes per 10 cm, whatever each mesh is made of
    ["mosaic", "38 × 38 cm"], // two passes make one square row
  ] as const)("of 64 × 64 in %s is %s", (stitch, label) =>
    expect(sizeLabel(settingsSize(settings(stitch, { cols: 64, rows: 64 })))).toBe(label));
  it("follows the custom gauge", () =>
    expect(settingsSize(settings("custom", { gaugeStitches: 20, gaugeRows: 24 }))).toEqual({ width: 30, height: 25 }));
  it("follows the user's own sample of that stitch only", () => {
    const own = settings("sc", { yarn: { samples: { sc: { stitches: 20 }, dc: { stitches: 10 } } } });
    expect(settingsSize(own).width).toBeCloseTo(30);
  });
  it("of a compiled filet pattern counts its physical columns", () =>
    expect(finishedSize(settings("filet"), 120, 60).width).toBeCloseTo(100));
  it("shows a decimal below 10 cm", () => expect(sizeLabel({ width: 2.54, height: 10.4 })).toBe("2,5 × 10 cm"));
});

describe("sample", () => {
  it("scales the typical metres with the stitches", () =>
    expect(sampleOf(settings("sc", { yarn: { samples: { sc: { stitches: 34 } } } })).metres).toBe(21));
  it("keeps the metres the user measured", () =>
    expect(sampleOf(settings("sc", { yarn: { samples: { sc: { stitches: 34, metres: 8.5 } } } })).metres).toBe(8.5));
  it("can be changed and returned to the typical value without touching other stitches", () => {
    const changed = withSample(settings("sc", { yarn: { ballMetres: 90, samples: { dc: { metres: 9 } } } }), "sc", { metres: 8 });
    expect(changed.yarn).toEqual({ ballMetres: 90, samples: { dc: { metres: 9 }, sc: { metres: 8 } } });
    expect(sampleOf(withSample(changed, "sc", { metres: undefined })).metres).toBe(10.5);
  });
});

describe("yarn estimate", () => {
  // 20 × 20 stitches of 0.5 cm are 10 × 10 cm: exactly one sample.
  const square = { gaugeStitches: 20, gaugeRows: 20, yarn: { ballMetres: 10, samples: { custom: { metres: 10 } } } };
  it("adds a 10 % margin and rounds each color up, so the total adds up", () => {
    const e = yarnEstimate(project("custom", [...fill(100), ...fill(300, 1)], 20, square));
    expect(e.metres).toEqual([3, 9]);
    expect(e.balls).toEqual([1, 1]);
    expect(e.total).toBe(12);
    expect(e.totalBalls).toBe(2);
  });
  it("does not round an exact number of metres up", () =>
    expect(yarnEstimate(project("custom", fill(400), 20, square)).metres).toEqual([11, 0]));
  it("leaves empty cells out", () =>
    expect(yarnEstimate(project("custom", [...fill(100), ...fill(300, -1)], 20, square)).metres).toEqual([3, 0]));
  it("uses the stitch the pattern was compiled with", () => {
    const p = project("dc", fill(400), 20, square);
    p.pattern!.madeFor = settings("custom", square);
    expect(yarnEstimate(p).metres[0]).toBe(11);
  });
  it.each([["sc", 1], ["c2c", 1], ["filet", 2], ["mosaic", 1]] as const)("uses the typical metres per area in %s", (stitch, perCol) => {
    const s = settings(stitch), { stitches, metres } = sampleOf(s);
    const cols = stitches * perCol, rows = stitches * (stitch === "mosaic" ? 2 : 1);
    const e = yarnEstimate(project(stitch, fill(cols * rows), cols));
    expect(e.metres[0]).toBe(Math.ceil(metres * (stitch === "sc" ? 1.15 : 1) * 1.1));
  });
});

describe("saved yarn settings", () => {
  const p = project("sc", fill(4), 2);
  it("survive saving, and older projects load without them", () => {
    const yarn = { ballMetres: 210, samples: { sc: { stitches: 18, metres: 9.5 } } };
    expect(projectSchema.parse({ ...p, settings: { ...p.settings, yarn } }).settings.yarn).toEqual(yarn);
    expect(projectSchema.parse(p).settings.yarn).toBeUndefined();
  });
  it("reject impossible numbers", () =>
    expect(projectSchema.safeParse({ ...p, settings: { ...p.settings, yarn: { ballMetres: 0 } } }).success).toBe(false));
  it("do not make a running compilation stale", () =>
    expect(compilationInputs({ ...p, settings: { ...p.settings, yarn: { ballMetres: 210 } } })).toBe(compilationInputs(p)));
});
