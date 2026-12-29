import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, afterAll, beforeAll } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { physicalDimensions } from "@/lib/crochet/stitches";
import { inputMarks } from "@/lib/crochet/recalculation";
import { loadProject, saveProject } from "@/lib/crochet/storage";
import type { Project } from "@/lib/crochet/types";
import { renderApp } from "@/test/app";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";
import { stubCanvas } from "../fabric/canvas-stubs";
import { RetouchStep } from "./RetouchStep";
import { useRetouch } from "./useRetouch";

// These steps show tabs on the phone only; the tests drive them there.
const desk = window.matchMedia;
beforeAll(() => {
  window.matchMedia = (query: string) => ({ ...desk(query), matches: true });
});
afterAll(() => {
  window.matchMedia = desk;
});

vi.mock("@/lib/crochet/render", () => ({
  rasterize: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
}));

let reply: ((cells: number) => void) | null;
beforeEach(() => {
  installFakeIndexedDB();
  localStorage.clear();
  stubCanvas();
  reply = null;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "Worker",
    class {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      postMessage(m: { id: number }) {
        reply = (cells) =>
          this.onmessage?.({
            data: {
              id: m.id,
              result: {
                cells: new Array<number>(cells).fill(0),
                palette: [
                  [255, 255, 255],
                  [255, 0, 0],
                ],
              },
            },
          });
      }
      terminate() {}
    },
  );
  // El dibujo mide 10 px por punto, sin acercar ni mover.
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    right: 100,
    bottom: 100,
    width: 100,
    height: 100,
    x: 0,
    y: 0,
  } as DOMRect);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function made(): Project {
  const settings = { ...defaultProject().settings, cols: 10, rows: 10 };
  return {
    ...defaultProject(),
    settings,
    layers: [],
    palette: [
      { id: "a", name: "Blanco", hex: "#ffffff" },
      { id: "b", name: "Rojo", hex: "#ff0000" },
    ],
    pattern: { cols: 10, rows: 10, cells: new Array<number>(100).fill(0), edited: false },
  };
}

let current: Project;
let history: ReturnType<typeof useRetouch>;
function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  const retouch = useRetouch({ project, update: (fn) => setProject((p) => fn(p)) });
  current = project;
  history = retouch;
  return <RetouchStep project={project} retouch={retouch} />;
}
const board = () => screen.getByLabelText("Cuadrícula del patrón");
const finger = (id: number, [x, y]: [number, number]) => ({
  pointerId: id,
  clientX: x * 10 + 5,
  clientY: y * 10 + 5,
  isPrimary: id === 1,
});
const down = (id: number, cell: [number, number]) =>
  fireEvent.pointerDown(board(), finger(id, cell));
const move = (id: number, cell: [number, number]) =>
  fireEvent.pointerMove(board(), finger(id, cell));
const up = (id: number, cell: [number, number]) => fireEvent.pointerUp(board(), finger(id, cell));
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const painted = () => current.pattern!.cells.flatMap((c, i) => (c === 1 ? [i] : []));
const view = () => document.querySelector<HTMLElement>(".pattern-content")!.style.transform;
function brush(initial = made()) {
  render(<Harness initial={initial} />);
  click("Pincel");
  click("Color Rojo");
}

describe("RetouchStep", () => {
  it("Mover, Pincel, Borrador, Bote y Cuentagotas; Limpiar puntos sueltos aparte", () => {
    render(<Harness initial={made()} />);
    const tools = screen.getByRole("group", { name: "Herramientas" });
    expect([...tools.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"))).toEqual([
      "Mover",
      "Pincel",
      "Borrador",
      "Bote",
      "Cuentagotas",
    ]);
    const clean = screen.getByRole("button", { name: "Limpiar puntos sueltos" });
    expect(tools.contains(clean)).toBe(false);
    expect(screen.getByLabelText("Tamaño máximo")).toBeTruthy();
  });

  it("con Mover, un dedo no pinta", () => {
    render(<Harness initial={made()} />);
    down(1, [1, 1]);
    move(1, [4, 1]);
    up(1, [4, 1]);
    expect(current.pattern!.cells).toEqual(made().pattern!.cells);
  });

  it("el segundo dedo cancela el trazo y mueve la vista", () => {
    brush();
    const before = view();
    down(1, [1, 1]);
    move(1, [3, 1]);
    down(2, [5, 5]);
    move(2, [8, 8]);
    up(1, [3, 1]);
    up(2, [8, 8]);
    expect(current.pattern!.cells).toEqual(made().pattern!.cells);
    expect(history.canUndo).toBe(false);
    expect(history.stroke).toBeNull();
    expect(view()).not.toBe(before);
  });

  it("un trazo entero es un solo deshacer", () => {
    brush();
    down(1, [1, 1]);
    move(1, [2, 1]);
    move(1, [2, 2]);
    up(1, [2, 2]);
    expect(painted()).toEqual([11, 12, 22]);
    act(() => history.undo());
    expect(painted()).toEqual([]);
    expect(history.canUndo).toBe(false);
  });

  it("un trazo rápido no deja huecos", () => {
    brush();
    down(1, [0, 0]);
    move(1, [5, 0]);
    move(1, [9, 4]);
    up(1, [9, 4]);
    expect(painted()).toEqual([0, 1, 2, 3, 4, 5, 16, 27, 38, 49]);
  });

  it("un toque pinta un punto; el borrador lo vacía", () => {
    brush();
    down(1, [2, 0]);
    up(1, [2, 0]);
    expect(painted()).toEqual([2]);
    click("Borrador");
    down(1, [2, 0]);
    up(1, [2, 0]);
    expect(current.pattern!.cells[2]).toBe(-1);
  });

  it("el bote rellena la zona y el cuentagotas toma su color y pasa al pincel", () => {
    const initial = made();
    initial.pattern!.cells[99] = 1;
    render(<Harness initial={initial} />);
    click("Cuentagotas");
    down(1, [9, 9]);
    up(1, [9, 9]);
    expect(screen.getByRole("button", { name: "Pincel" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: "Color Rojo" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    click("Bote");
    down(1, [0, 0]);
    up(1, [0, 0]);
    expect(painted()).toHaveLength(100);
  });

  it("limpiar puntos sueltos es un paso que se deshace", () => {
    const initial = made();
    initial.pattern!.cells[55] = 1;
    render(<Harness initial={initial} />);
    click("Limpiar puntos sueltos");
    expect(painted()).toEqual([]);
    act(() => history.undo());
    expect(painted()).toEqual([55]);
  });

  it("Ctrl+Z deshace y Ctrl+Y rehace", () => {
    brush();
    down(1, [2, 0]);
    up(1, [2, 0]);
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    expect(painted()).toEqual([]);
    fireEvent.keyDown(window, { key: "y", ctrlKey: true });
    expect(painted()).toEqual([2]);
  });
});

describe("Retoques en /imagen", () => {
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
  const undo = () => screen.queryByRole<HTMLButtonElement>("button", { name: "Deshacer" });
  const tab = (name: RegExp) =>
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Fases del proyecto" })).getByRole("button", {
        name,
      }),
    );

  it("sobrevive al cambio de paso y se vacía al recalcular", async () => {
    const project = { ...made(), name: "Retocada", layers: [layer] };
    const size = physicalDimensions(project.settings);
    await saveProject("a", project);
    await renderApp("/imagen?paso=retoques");
    await waitFor(() => expect(screen.getByRole("banner").textContent).toContain("Retocada"));
    expect(undo()!.disabled).toBe(true);
    click("Pincel");
    click("Color Rojo");
    down(1, [2, 0]);
    up(1, [2, 0]);
    expect(undo()!.disabled).toBe(false);

    tab(/Colores/);
    await waitFor(() => expect(undo()).toBeNull());
    tab(/Retoques/);
    await waitFor(() => expect(undo()!.disabled).toBe(false));

    // Con retoques, cambiar un ajuste no recalcula solo: hay que pedirlo.
    tab(/Colores/);
    fireEvent.keyDown(await screen.findByRole("slider", { name: "Colores" }), {
      key: "ArrowRight",
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(await screen.findByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(reply).not.toBeNull());
    act(() => reply!(size.cols * size.rows));
    tab(/Retoques/);
    await waitFor(() => expect(undo()!.disabled).toBe(true));
  });

  // Más que SETTLE_MS: lo que se fuera a calcular solo ya se habría pedido.
  const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 450)));
  const redoKey = () => fireEvent.keyDown(window, { key: "y", ctrlKey: true });
  const stored = async () => (await loadProject()).project!;
  const colors = async () =>
    fireEvent.keyDown(await screen.findByRole("slider", { name: "Colores" }), {
      key: "ArrowRight",
    });

  const changes = {
    "un trazo": async () => {
      click("Pincel");
      click("Color Rojo");
      down(1, [2, 0]);
      up(1, [2, 0]);
      tab(/Colores/);
      await colors();
    },
    "un cambio de paleta": async () => {
      tab(/Colores/);
      fireEvent.click(await screen.findByRole("tab", { name: "Paleta" }));
      click("Añadir color");
      fireEvent.click(screen.getByRole("tab", { name: "Cantidad" }));
      await colors();
    },
  };

  /** Un ajuste pendiente y, en Retoques, el único retoque deshecho. */
  async function undone(change: keyof typeof changes) {
    const project = { ...made(), name: "Retocada", layers: [layer] };
    project.pattern!.madeWith = inputMarks(project);
    await saveProject("a", project);
    await renderApp("/imagen?paso=retoques");
    await waitFor(() => expect(screen.getByRole("banner").textContent).toContain("Retocada"));
    await changes[change]();
    tab(/Retoques/);
    await screen.findByRole("button", { name: "Actualizar" });
    await waitFor(() => expect(undo()!.disabled).toBe(false));
    const retouched = await waitFor(async () => {
      const saved = await stored();
      expect(saved.pattern!.edited || saved.pattern!.paletteEdited).toBe(true);
      return saved;
    });
    fireEvent.click(undo()!);
    expect(undo()!.disabled).toBe(true);
    await settle();
    return { project, retouched };
  }

  it.each(["un trazo", "un cambio de paleta"] as const)(
    "deshacer %s con un ajuste pendiente no recalcula y deja rehacer",
    async (change) => {
      const { project, retouched } = await undone(change);
      expect(reply).toBeNull();
      expect(screen.getByRole("button", { name: "Actualizar" })).toBeTruthy();
      await waitFor(async () => {
        const saved = await stored();
        expect(saved.pattern).toEqual(project.pattern);
        expect(saved.palette).toEqual(project.palette);
      });
      redoKey();
      expect(undo()!.disabled).toBe(false);
      await waitFor(async () => {
        const saved = await stored();
        expect(saved.pattern).toEqual(retouched.pattern);
        expect(saved.palette).toEqual(retouched.palette);
      });
    },
  );

  it.each([/Colores/, /Tejer/])("al pasar a otro paso (%s) recalcula solo", async (step) => {
    await undone("un trazo");
    expect(reply).toBeNull();
    tab(step);
    await waitFor(() => expect(reply).not.toBeNull());
  });

  it("«Actualizar» recalcula en ese estado", async () => {
    await undone("un trazo");
    const size = physicalDimensions((await stored()).settings);
    expect(reply).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(reply).not.toBeNull());
    act(() => reply!(size.cols * size.rows));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Actualizar" })).toBeNull());
    redoKey();
    expect(undo()!.disabled).toBe(true);
  });
});
