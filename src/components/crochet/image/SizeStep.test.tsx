import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import type { Project } from "@/lib/crochet/types";
import { sizeLabel, settingsSize } from "@/lib/crochet/yarn";
import { stubCanvas } from "../fabric/canvas-stubs";
import { SizeStep } from "./SizeStep";

beforeEach(() => {
  stubCanvas();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

let current: Project;
function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  current = project;
  return <SizeStep project={project} update={(fn) => setProject((p) => fn(p))} />;
}
const base = (): Project => ({ ...defaultProject(), pattern: null });
const type = (label: string, value: string) => {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

describe("SizeStep", () => {
  it("Tamaño muestra la medida final y no pasa de 10.000 puntos", () => {
    render(<Harness initial={base()} />);
    expect(screen.getByRole("tabpanel").textContent).toContain(sizeLabel(settingsSize(current.settings)));
    type("Columnas (puntos)", "200");
    expect(current.settings.cols * current.settings.rows).toBeLessThanOrEqual(10_000);
    expect(current.settings.cols).toBe(Math.floor(10_000 / 64));
    type("Filas", "400");
    expect(current.settings.cols * current.settings.rows).toBeLessThanOrEqual(10_000);
    expect(screen.getByRole("tabpanel").textContent).toContain("10.000 puntos");
    fireEvent.click(screen.getByRole("button", { name: "Restablecer columnas" }));
    expect(current.settings.cols * current.settings.rows).toBeLessThanOrEqual(10_000);
  });
  it("Puntada: tipo y muestra de 10 cm; Lectura: sentido y esquina", () => {
    render(<Harness initial={base()} />);
    tab("Puntada");
    fireEvent.change(screen.getByLabelText(/Tipo de puntada/), { target: { value: "c2c" } });
    expect(current.settings).toMatchObject({ stitch: "c2c", reading: "diagonal" });
    fireEvent.click(screen.getByRole("button", { name: "Restablecer tipo de puntada" }));
    expect(current.settings).toMatchObject({ stitch: "sc", reading: "zigzag" });
    type("Puntos en 10 cm", "22");
    expect(current.settings.yarn?.samples?.sc?.stitches).toBe(22);
    fireEvent.click(screen.getByRole("button", { name: "Restablecer muestra" }));
    expect(current.settings.yarn?.samples?.sc?.stitches).toBeUndefined();
    tab("Lectura");
    fireEvent.change(screen.getByLabelText("Lectura"), { target: { value: "linear" } });
    fireEvent.change(screen.getByLabelText("Esquina de inicio"), { target: { value: "tl" } });
    expect(current.settings).toMatchObject({ reading: "linear", start: "tl" });
    fireEvent.click(screen.getByRole("button", { name: "Restablecer lectura" }));
    fireEvent.click(screen.getByRole("button", { name: "Restablecer esquina" }));
    expect(current.settings).toMatchObject({ reading: "zigzag", start: "br" });
  });
});
