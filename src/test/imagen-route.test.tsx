import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyCompilation } from "@/lib/crochet/compilation-result";
import { defaultProject } from "@/lib/crochet/defaults";
import { physicalDimensions } from "@/lib/crochet/stitches";
import { saveProject } from "@/lib/crochet/storage";
import type { Project } from "@/lib/crochet/types";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { renderApp } from "./app";
import { installFakeIndexedDB } from "./fake-indexeddb";

vi.mock("@/lib/crochet/render", async (original) => ({
  ...(await original<typeof import("@/lib/crochet/render")>()),
  rasterize: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
}));

interface Message { id: number; req: { opts: { autoPalette: boolean } } }
let workers: { posted: Message[]; onmessage: ((e: { data: unknown }) => void) | null }[];
const posted = () => workers.flatMap((w) => w.posted);

beforeEach(() => {
  installFakeIndexedDB();
  localStorage.clear();
  stubCanvas();
  workers = [];
  vi.stubGlobal("Worker", function () {
    const w = {
      posted: [] as Message[],
      onmessage: null as ((e: { data: unknown }) => void) | null,
      onerror: null,
      postMessage(m: Message) { w.posted.push(m); },
      terminate() {},
    };
    workers.push(w);
    return w;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const settings = { ...defaultProject().settings, cols: 10, rows: 10 };
const { cols, rows } = physicalDimensions(settings);
const layer = { id: "l", name: "x", src: "data:image/png;base64,AA==", naturalW: 1, naturalH: 1, x: 0, y: 0, scale: 1, rotation: 0,
  flipX: false, flipY: false, opacity: 1, crop: { x: 0, y: 0, w: 1, h: 1 }, visible: true };
function made(): Project {
  const unmade: Project = { ...defaultProject(), settings, pattern: null, layers: [layer] };
  return applyCompilation(unmade, { cells: new Array<number>(cols * rows).fill(0), palette: [[255, 255, 255], [255, 0, 0]] }, cols, rows);
}
async function openAt(step: string, project: Project) {
  await saveProject("a", project, true);
  const view = renderApp(`/imagen?paso=${step}`);
  await screen.findByRole("navigation", { name: "Fases del proyecto" });
  await waitFor(() => expect(screen.queryByText(/Abriendo/)).toBeNull());
  return view;
}
const goTo = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("/imagen", () => {
  it("entrar en Tejer tras cambiar el tamaño calcula una vez", async () => {
    await openAt("medidas", made());
    const input = await screen.findByLabelText("Columnas (puntos)");
    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.blur(input);
    expect(posted()).toHaveLength(0);
    goTo(/Tejer/);
    await waitFor(() => expect(posted()).toHaveLength(1));
    await act(() => new Promise((r) => setTimeout(r, 500)));
    expect(posted()).toHaveLength(1);
  });
  it("con retoques aparece el aviso y se puede ir a Tejer sin actualizar", async () => {
    const project = made();
    project.pattern = { ...project.pattern!, edited: true };
    project.compile = { ...project.compile, colors: 9 };
    await openAt("colores", project);
    expect((await screen.findByRole("alert")).textContent).toContain("número de colores");
    goTo(/Tejer/);
    await waitFor(() => expect(screen.queryByRole("tab", { name: "Cantidad" })).toBeNull());
    expect(screen.getByRole("button", { name: "Actualizar" })).toBeTruthy();
    expect(posted()).toHaveLength(0);
  });
  it("Retoques compila con el mismo cálculo: un solo trabajador", async () => {
    const project = made();
    project.pattern = { ...project.pattern!, edited: true };
    project.compile = { ...project.compile, colors: 9 };
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await openAt("retoques", project);
    fireEvent.click(await screen.findByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(posted()).toHaveLength(1));
    expect(workers).toHaveLength(1);
    // With 9 colors asked for, the shared compile derives a new palette.
    expect(posted()[0]!.req.opts.autoPalette).toBe(true);
  });
  it("cambiar la paleta en Colores la protege", async () => {
    await openAt("colores", made());
    fireEvent.click(await screen.findByRole("tab", { name: "Paleta" }));
    fireEvent.click(await screen.findByRole("button", { name: /Añadir color/ }));
    const { loadProject } = await import("@/lib/crochet/storage");
    await waitFor(async () => {
      const stored = await loadProject();
      expect("project" in stored && stored.project?.pattern?.paletteEdited).toBe(true);
    }, { timeout: 3000 });
  });
  it("con patrón y sin foto, Colores, Retoques y Tejer siguen abiertos y no ofrecen recalcular", async () => {
    await openAt("retoques", { ...made(), layers: [] });
    expect(screen.queryByRole("button", { name: "Actualizar" })).toBeNull();
    goTo(/Colores/);
    await screen.findByRole("tab", { name: "Paleta" });
    expect(screen.queryByRole("slider")).toBeNull();
    goTo(/Tejer/);
    await waitFor(() => expect(screen.queryByRole("tab", { name: "Paleta" })).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(posted()).toHaveLength(0);
  });
});
