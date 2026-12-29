import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { physicalRatio } from "@/lib/crochet/stitches";
import { Drawing } from "./Drawing";

const canvas = vi.hoisted(() => ({ ratio: 0 }));
vi.mock("../PatternCanvas", () => ({
  PatternCanvas: ({ ratio }: { ratio: number }) => {
    canvas.ratio = ratio;
    return null;
  },
}));
afterEach(cleanup);

describe("Drawing", () => {
  it.each([
    ["usa la puntada con que se hizo el patrón", true, "sc"],
    ["sin madeFor usa los ajustes actuales", false, "filet"],
  ] as const)("%s", (_, noted, drawnAs) => {
    const made = defaultProject();
    const { madeFor, ...rest } = made.pattern!;
    render(
      <Drawing
        project={{
          ...made,
          settings: { ...made.settings, stitch: "filet" },
          pattern: noted ? { ...rest, madeFor: { ...madeFor!, stitch: "sc" } } : rest,
        }}
      />,
    );
    expect(canvas.ratio).toBe(physicalRatio({ ...made.settings, stitch: drawnAs }));
  });
});
