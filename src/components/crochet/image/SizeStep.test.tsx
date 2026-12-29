import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, afterAll, beforeAll } from "vitest";
import { applyCompilation } from "@/lib/crochet/compilation-result";
import { defaultProject } from "@/lib/crochet/defaults";
import { physicalDimensions } from "@/lib/crochet/stitches";
import type { Project } from "@/lib/crochet/types";
import { sizeLabel, settingsSize } from "@/lib/crochet/yarn";
import { stubCanvas } from "../fabric/canvas-stubs";
import { SizeStep } from "./SizeStep";

// These steps show tabs on the phone only; the tests drive them there.
const desk = window.matchMedia;
beforeAll(() => {
  window.matchMedia = (query: string) => ({ ...desk(query), matches: true });
});
afterAll(() => {
  window.matchMedia = desk;
});

beforeEach(() => {
  stubCanvas();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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

const layer = {
  id: "l",
  name: "x",
  src: "data:image/png;base64,AA==",
  naturalW: 1,
  naturalH: 1,
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
  opacity: 1,
  crop: { x: 0, y: 0, w: 1, h: 1 },
  visible: true,
};
/** A project whose pattern matches its photo and settings. */
function made(): Project {
  const settings = { ...defaultProject().settings, cols: 10, rows: 10 };
  const { cols, rows } = physicalDimensions(settings);
  const unmade: Project = { ...defaultProject(), settings, pattern: null, layers: [layer] };
  return applyCompilation(
    unmade,
    { cells: new Array<number>(cols * rows).fill(0), palette: [[255, 255, 255]] },
    cols,
    rows,
  );
}
const AUTO = /se actualiza al entrar en Colores/;
const ASK = /se queda como está hasta que pulses «Actualizar» en Colores/;
const NO_PHOTO = /Sin foto, el patrón no se puede recalcular/;
/** Which of the three messages are under the drawing. */
const messages = () => [AUTO, ASK, NO_PHOTO].filter((m) => screen.queryByText(m));

describe("SizeStep", () => {
  it("Tamaño muestra la medida final y no pasa de 10.000 puntos", () => {
    render(<Harness initial={base()} />);
    expect(screen.getByRole("tabpanel").textContent).toContain(
      sizeLabel(settingsSize(current.settings)),
    );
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
  it.each([
    ["c2c", "Bloques en 10 cm"],
    ["filet", "Mallas en 10 cm"],
  ] as const)("la muestra de %s se pide en sus unidades", (stitch, label) => {
    const project = base();
    render(<Harness initial={{ ...project, settings: { ...project.settings, stitch } }} />);
    tab("Puntada");
    expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe("6");
  });
  it("sin retoques avisa de que el dibujo se actualiza al entrar en Colores", () => {
    render(<Harness initial={made()} />);
    expect(messages()).toEqual([]);
    type("Columnas (puntos)", "12");
    expect(messages()).toEqual([AUTO]);
  });
  it("con trabajo propio avisa de que el dibujo se queda hasta pulsar Actualizar", () => {
    const project = made();
    render(<Harness initial={{ ...project, pattern: { ...project.pattern!, edited: true } }} />);
    expect(messages()).toEqual([]);
    type("Columnas (puntos)", "12");
    expect(messages()).toEqual([ASK]);
  });
  it("con patrón y sin foto visible explica que no se puede recalcular", () => {
    render(<Harness initial={{ ...made(), layers: [{ ...layer, visible: false }] }} />);
    expect(messages()).toEqual([NO_PHOTO]);
    type("Columnas (puntos)", "12");
    expect(messages()).toEqual([NO_PHOTO]);
  });
  it("sin patrón todavía no muestra ningún aviso", () => {
    render(<Harness initial={{ ...base(), layers: [layer] }} />);
    type("Columnas (puntos)", "12");
    expect(messages()).toEqual([]);
  });
});
