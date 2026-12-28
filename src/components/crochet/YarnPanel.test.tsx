import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import type { Project } from "@/lib/crochet/types";
import { YarnPanel } from "./YarnPanel";

afterEach(cleanup);

let current: Project;
function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  current = project;
  return <YarnPanel project={project} update={(fn) => setProject((p) => fn(p))} />;
}
// 10 × 10 cm of 20 × 20 stitches: three quarters in red, one in white.
const sample = (): Project => ({
  ...defaultProject(), layers: [],
  settings: { ...defaultProject().settings, stitch: "custom", gaugeStitches: 20, gaugeRows: 20, yarn: { ballMetres: 5, samples: { custom: { metres: 10 } } } },
  palette: [{ id: "a", hex: "#ffffff", name: "Blanco" }, { id: "b", hex: "#ff0000", name: "Rojo" }, { id: "c", hex: "#0000ff", name: "Azul" }],
  pattern: { cols: 20, rows: 20, cells: [...Array<number>(100).fill(0), ...Array<number>(300).fill(1)] },
});
const input = (label: RegExp) => screen.getByLabelText<HTMLInputElement>(label);
const row = (name: string) => screen.getByText(name).closest("li")!.textContent;

describe("YarnPanel", () => {
  it("lists metres and balls of each color in use, with the size and the total", () => {
    render(<Harness initial={sample()} />);
    expect(row("Blanco")).toContain("≈ 3 m · 1 ovillo");
    expect(row("Rojo")).toContain("≈ 9 m · 2 ovillos");
    expect(row("Total")).toContain("≈ 12 m · 3 ovillos");
    expect(screen.queryByText("Azul")).toBeNull();
    expect(screen.getByText(/≈ 10 × 10 cm de pieza/)).toBeTruthy();
  });
  it("recalculates with the metres on the label and in the sample, decimals included", () => {
    render(<Harness initial={sample()} />);
    fireEvent.change(input(/^Metros por ovillo/), { target: { value: "50" } });
    expect(row("Rojo")).toContain("1 ovillo");
    fireEvent.change(input(/^Metros en 10/), { target: { value: "20.5" } });
    expect(row("Rojo")).toContain("≈ 17 m");
    expect(current.settings.yarn).toEqual({ ballMetres: 50, samples: { custom: { metres: 20.5 } } });
  });
  it("returns to the typical metres", () => {
    render(<Harness initial={sample()} />);
    fireEvent.click(screen.getByRole("button", { name: /valor típico/ }));
    expect(input(/^Metros en 10/).value).toBe("12.4");
    expect(screen.queryByRole("button", { name: /valor típico/ })).toBeNull();
  });
  it("shows nothing without a pattern", () => {
    const { container } = render(<Harness initial={{ ...sample(), pattern: null }} />);
    expect(container.textContent).toBe("");
  });
});
