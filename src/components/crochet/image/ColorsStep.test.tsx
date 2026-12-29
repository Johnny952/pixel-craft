import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi, afterAll, beforeAll } from "vitest";
import { applyCompilation } from "@/lib/crochet/compilation-result";
import { defaultProject } from "@/lib/crochet/defaults";
import { physicalDimensions } from "@/lib/crochet/stitches";
import type { Project } from "@/lib/crochet/types";
import { stubCanvas } from "../fabric/canvas-stubs";
import { ColorsStep } from "./ColorsStep";
import { useAutoCompile } from "./useAutoCompile";

// These steps show tabs on the phone only; the tests drive them there.
const desk = window.matchMedia;
beforeAll(() => {
  window.matchMedia = (query: string) => ({ ...desk(query), matches: true });
});
afterAll(() => {
  window.matchMedia = desk;
});

vi.mock("../PatternCanvas", () => ({ PatternCanvas: () => <div data-testid="patron" /> }));
vi.mock("@/lib/crochet/render", () => ({
  rasterize: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
}));

let posted: number;
beforeEach(() => {
  posted = 0;
  stubCanvas();
  vi.useFakeTimers();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("Worker", function () {
    return {
      onmessage: null,
      onerror: null,
      postMessage() {
        posted++;
      },
      terminate() {},
    };
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settings = { ...defaultProject().settings, cols: 10, rows: 10 };
const { cols, rows } = physicalDimensions(settings);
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
function made(): Project {
  const unmade: Project = { ...defaultProject(), settings, pattern: null, layers: [layer] };
  return applyCompilation(
    unmade,
    {
      cells: new Array<number>(cols * rows).fill(0),
      palette: [
        [255, 255, 255],
        [255, 0, 0],
        [0, 0, 255],
      ],
    },
    cols,
    rows,
  );
}

let current: Project;
function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  current = project;
  const compile = useAutoCompile({
    project,
    update: (fn) => setProject((p) => fn(p)),
    active: true,
    onReplaced: () => {},
  });
  return (
    <ColorsStep
      project={project}
      update={(fn) => setProject((p) => fn(p))}
      record={(fn) => setProject((p) => fn(p))}
      compile={compile}
    />
  );
}
const settle = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
async function mount(initial: Project) {
  const root = createRootRoute({ component: () => <Harness initial={initial} /> });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router as never} />);
  await settle();
}
const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const open = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Cambiar ${name}`) }));
  await settle();
  return screen.getByRole("dialog");
};

describe("ColorsStep", () => {
  it("Colores: Cantidad, Paleta, Imagen y Avanzado reúnen los controles de hoy", async () => {
    await mount(made());
    expect(screen.getByTestId("patron")).toBeTruthy();
    for (const label of ["Colores", "Generar paleta automáticamente", "Color de fondo"])
      expect(screen.getByLabelText(label)).toBeTruthy();
    tab("Paleta");
    expect(screen.getAllByRole("button", { name: /^Cambiar / })).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Añadir color" })).toBeTruthy();
    tab("Imagen");
    for (const label of [
      "Brillo",
      "Contraste",
      "Saturación",
      "Nitidez",
      "Suavizado bilateral",
      "Posterización (0: sin filtro)",
    ])
      expect(screen.getByRole("slider", { name: label })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("slider", { name: "Brillo" }), { key: "ArrowRight" });
    expect(current.compile.brightness).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Restablecer brillo" }));
    expect(current.compile.brightness).toBe(0);
    tab("Avanzado");
    for (const label of ["Muestreo", "Reducción de paleta", "Dithering"])
      expect(screen.getByLabelText(label)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Dithering"), { target: { value: "fs" } });
    expect(screen.getByRole("slider", { name: "Intensidad" })).toBeTruthy();
  });
  it.each([
    [
      "cambiar",
      async () => {
        const sheet = await open("Color 2");
        const hex = within(sheet).getByLabelText("HEX");
        fireEvent.change(hex, { target: { value: "#00ff00" } });
        fireEvent.blur(hex);
      },
    ],
    [
      "renombrar",
      async () => {
        const sheet = await open("Color 2");
        fireEvent.change(within(sheet).getByLabelText("Nombre del color"), {
          target: { value: "Rojo teja" },
        });
      },
    ],
    [
      "agregar",
      async () => {
        fireEvent.click(screen.getByRole("button", { name: "Añadir color" }));
      },
    ],
    [
      "fusionar",
      async () => {
        const sheet = await open("Color 2");
        fireEvent.click(within(sheet).getByRole("button", { name: "Fusionar colores" }));
      },
    ],
    [
      "borrar",
      async () => {
        const sheet = await open("Color 2");
        fireEvent.click(within(sheet).getByRole("button", { name: "Borrar color" }));
      },
    ],
  ])("%s un color protege la paleta", async (_, change) => {
    const initial = made();
    initial.palette = initial.palette.map((y, i) => ({ ...y, name: `Color ${i + 1}` }));
    await mount(initial);
    tab("Paleta");
    expect(current.pattern?.paletteEdited).toBeFalsy();
    await change();
    await settle();
    expect(current.pattern?.paletteEdited).toBe(true);
    expect(current.palette).not.toEqual(initial.palette);
  });
  it("cambiar un color no recalcula", async () => {
    await mount(made());
    tab("Paleta");
    fireEvent.click(screen.getByRole("button", { name: "Añadir color" }));
    const sheet = await open("Hilo 4");
    fireEvent.click(within(sheet).getByRole("button", { name: "Fusionar colores" }));
    await settle();
    expect(posted).toBe(0);
  });
  it("sin foto no ofrece recalcular, pero la paleta se puede cambiar", async () => {
    await mount({ ...made(), layers: [] });
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByLabelText("Generar paleta automáticamente")).toBeNull();
    expect(screen.getByRole("tabpanel").textContent).toContain("foto");
    tab("Paleta");
    fireEvent.click(screen.getByRole("button", { name: "Añadir color" }));
    expect(current.palette).toHaveLength(4);
    expect(posted).toBe(0);
  });
});
