import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { projectSchema } from "@/lib/crochet/project-schema";
import type { Project } from "@/lib/crochet/types";
import { PalettePanel } from "./PalettePanel";

afterEach(cleanup);

let current: Project;
function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  const [selected, setSelected] = useState(0);
  current = project;
  return <PalettePanel project={project} update={(fn) => setProject((p) => fn(p))} record={(fn) => setProject((p) => fn(p))} selected={selected} onSelect={setSelected} />;
}

const threeColors = (): Project => ({
  ...defaultProject(),
  layers: [],
  palette: [
    { id: "a", hex: "#ffffff", name: "Blanco" },
    { id: "b", hex: "#ff0000", name: "Rojo" },
    { id: "c", hex: "#0000ff", name: "Azul" },
  ],
  pattern: { cols: 3, rows: 1, cells: [0, 1, 2] },
});

describe("PalettePanel", () => {
  it("keeps the chosen merge target when the palette shrinks, and the project stays loadable", () => {
    render(<Harness initial={threeColors()} />);
    fireEvent.change(screen.getByLabelText("Color de destino"), { target: { value: screen.getByRole<HTMLOptionElement>("option", { name: "Azul" }).value } });
    fireEvent.click(screen.getByLabelText("Fusionar colores"));
    expect(current.pattern?.cells).toEqual([1, 0, 1]);
    fireEvent.click(screen.getByLabelText("Fusionar colores"));
    expect(current.palette.map((c) => c.id)).toEqual(["c"]);
    expect(current.pattern?.cells).toEqual([0, 0, 0]);
    expect(projectSchema.safeParse(current).success).toBe(true);
  });
  it("limits color names to what can be saved", () => {
    render(<Harness initial={threeColors()} />);
    expect(screen.getByLabelText("Nombre del color 1")).toHaveAttribute("maxlength", "200");
  });
});
