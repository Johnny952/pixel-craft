import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyCompilation } from "@/lib/crochet/compilation-result";
import { defaultProject } from "@/lib/crochet/defaults";
import { physicalDimensions } from "@/lib/crochet/stitches";
import { saveFabric } from "@/lib/crochet/fabric/storage";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { loadProject, saveProject } from "@/lib/crochet/storage";
import type { Project } from "@/lib/crochet/types";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { jsonFile, renderApp } from "./app";
import { oldProject } from "./old-project";
import { stubTokens } from "./stub-tokens";
import { installFakeIndexedDB } from "./fake-indexeddb";

vi.mock("@/lib/crochet/render", async (original) => ({
  ...(await original<typeof import("@/lib/crochet/render")>()),
  rasterize: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
}));

interface Message { id: number; req: { opts: { autoPalette: boolean } } }
let workers: { posted: Message[]; onmessage: ((e: { data: unknown }) => void) | null }[];
const posted = () => workers.flatMap((w) => w.posted);

let contexts: ReturnType<typeof stubCanvas>;
beforeEach(() => {
  installFakeIndexedDB();
  localStorage.clear();
  contexts = stubCanvas();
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
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); document.documentElement.classList.remove("dark"); });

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
    expect((await screen.findByRole("status")).textContent).toContain("número de colores");
    goTo(/Tejer/);
    await waitFor(() => expect(screen.queryByRole("region", { name: "Cantidad" })).toBeNull());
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
    fireEvent.click(await screen.findByRole("button", { name: /Añadir color/ }));
    // Lo que se ve: el color nuevo entra en la paleta, y queda guardado como elegido a mano.
    expect(screen.getByRole("textbox", { name: "Nombre del color 3" })).toBeTruthy();
    await waitFor(async () => {
      const stored = await loadProject();
      expect("project" in stored && stored.project?.pattern?.paletteEdited).toBe(true);
    }, { timeout: 3000 });
  });
  it("con patrón y sin foto, Colores, Retoques y Tejer siguen abiertos y no ofrecen recalcular", async () => {
    await openAt("retoques", { ...made(), layers: [] });
    expect(screen.queryByRole("button", { name: "Actualizar" })).toBeNull();
    goTo(/Colores/);
    await screen.findByRole("heading", { name: "Paleta de hilos" });
    expect(screen.queryByRole("slider")).toBeNull();
    goTo(/Tejer/);
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Paleta de hilos" })).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Actualizar" })).toBeNull();
    expect(posted()).toHaveLength(0);
  });
});

describe("/imagen en escritorio", () => {
  const colorName = (n: number) => screen.getByRole<HTMLInputElement>("textbox", { name: `Nombre del color ${n}` });
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  // Cambiar de paso es navegar: hay que esperar a llegar. Tejer quita la barra de fases.
  const reach = async (name: RegExp) => {
    goTo(name);
    await waitFor(() =>
      name.source === "Tejer"
        ? expect(screen.queryByRole("navigation", { name: "Fases del proyecto" })).toBeNull()
        : expect(screen.getByRole("button", { name }).getAttribute("aria-current")).toBe("step"),
    );
  };

  it("en escritorio, Colores y Retoques muestran paleta e hilo por color", async () => {
    await openAt("colores", made());
    for (const step of [null, /Retoques/]) {
      if (step) await reach(step);
      const aside = within(await screen.findByRole("complementary"));
      expect(aside.getByRole("heading", { name: "Paleta de hilos" })).toBeTruthy();
      expect(aside.getByRole("heading", { name: "Lana aproximada" })).toBeTruthy();
      expect(screen.getAllByRole("heading", { name: "Paleta de hilos" })).toHaveLength(1);
    }
  });

  it("en escritorio ningún control queda tras una pestaña", async () => {
    await openAt("foto", made());
    const sections = (names: string[]) => {
      expect(screen.queryAllByRole("tab")).toHaveLength(0);
      for (const name of names) expect(screen.getByRole("region", { name })).toBeTruthy();
    };
    sections(["Encuadre", "Capas", "Ajuste fino"]);
    await reach(/Tamaño/);
    sections(["Tamaño", "Puntada", "Lectura"]);
    await reach(/Colores/);
    sections(["Cantidad", "Imagen", "Avanzado"]);
    await reach(/Retoques/);
    fireEvent.click(screen.getByRole("checkbox", { name: "Mostrar cuadrícula" }));
  });

  it("deshacer en Retoques devuelve el color cambiado en Colores", async () => {
    await openAt("colores", made());
    const before = colorName(1).value;
    fireEvent.change(colorName(1), { target: { value: "M" } });
    fireEvent.change(colorName(1), { target: { value: "Marfil" } });
    await reach(/Retoques/);
    press("Deshacer");
    // Escribir un nombre es un solo cambio, no uno por letra.
    expect(colorName(1).value).toBe(before);
  });

  const TOOLS = ["Exportar proyecto", "PDF", "PNG", /Modo (oscuro|claro)/, "Ayuda"];
  const tools = async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Más" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Más" }));
    expect(sheet.getByRole("textbox", { name: /Nombre del (proyecto|tejido)/ })).toBeTruthy();
    return sheet;
  };
  const close = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  };

  // Un paso por caso: buscar por rol en todo el taller es lento y los cinco juntos pasan de 5 s.
  const everyStep = ["escritorio", "celular"].flatMap((screenKind) => ["Foto", "Tamaño", "Colores", "Retoques", "Tejer"].map((step) => [step, screenKind]));
  it.each(everyStep)("⋯ en %s ofrece nombre, exportar, PDF, PNG, tema y ayuda (%s)", async (step, screenKind) => {
    const desk = window.matchMedia;
    if (screenKind === "celular") window.matchMedia = (q) => ({ ...desk(q), matches: true });
    try {
      await openAt("foto", made());
      await reach(new RegExp(step));
      const sheet = await tools();
      for (const name of TOOLS) expect(sheet.getByRole("button", { name: typeof name === "string" ? new RegExp(name) : name })).toBeTruthy();
      fireEvent.click(sheet.getByRole("button", { name: "Ayuda" }));
      expect(await screen.findByRole("dialog", { name: "Tu taller, punto a punto" })).toBeTruthy();
    } finally {
      window.matchMedia = desk;
    }
  });

  it.each(["inicio", "vueltas", "color", "tejer"])("⋯ de un tejido en %s ofrece nombre, exportar, tema y ayuda, sin PDF ni PNG", async (step) => {
    await saveFabric("f", sampleDoily(), true);
    renderApp(`/tejidos?paso=${step}`);
    const sheet = await tools();
    for (const name of [/Exportar/, /Modo (oscuro|claro)/, "Ayuda"]) expect(sheet.getByRole("button", { name })).toBeTruthy();
    expect(sheet.queryByRole("button", { name: /PDF|PNG/ })).toBeNull();
    fireEvent.click(sheet.getByRole("button", { name: "Ayuda" }));
    expect(await screen.findByRole("dialog", { name: "Cómo diseñar un tejido" })).toBeTruthy();
  });

  it("un archivo exportado con la versión anterior abre con avance, notas y tiempo (imagen)", async () => {
    const old: Project = { ...oldProject(), progress: { mode: "row", step: 1, position: 7 }, lineNotes: { f2: { text: "cambiar de ovillo" } }, workedSeconds: 3725 };
    const { container } = await openAt("foto", made());
    fireEvent.change(container.querySelector('input[accept*="json"]')!, { target: { files: [jsonFile(old)] } });
    await waitFor(async () => {
      const work = await loadProject();
      expect(work.project).toMatchObject({ progress: old.progress, lineNotes: old.lineNotes, workedSeconds: 3725 });
    });
    // Un proyecto ya empezado se abre tejiendo.
    expect((await screen.findByRole("timer")).textContent).toContain("1:02:05");
  });

  it("un proyecto importado sin avance abre en Foto, como desde el menú", async () => {
    const view = await openAt("medidas", made());
    const imported = { ...made(), name: "Otro sin empezar" };
    fireEvent.change(view.container.querySelector('input[accept*="json"]')!, { target: { files: [jsonFile(imported)] } });
    await waitFor(async () => expect((await loadProject()).project?.name).toBe("Otro sin empezar"));
    await waitFor(() => expect(view.router.state.location.search).toEqual({ paso: "foto" }));
  });

  it("un archivo exportado con la versión anterior abre con avance, notas y tiempo (tejido)", async () => {
    const sample = sampleDoily();
    const old = { ...sample, progress: { mode: "stitch", round: 1, done: 2 }, lineNotes: { [sample.rounds[1]!.id]: { text: "cambiar de ovillo" } }, workedSeconds: 3725 };
    const { container } = await openAt("foto", made());
    fireEvent.change(container.querySelector('input[accept*="json"]')!, { target: { files: [jsonFile(old)] } });
    // Un tejido ya empezado se abre tejiendo.
    expect((await screen.findByRole("timer")).textContent).toContain("1:02:05");
    const { loadFabric } = await import("@/lib/crochet/fabric/storage");
    expect((await loadFabric()).fabric).toMatchObject({ progress: old.progress, lineNotes: old.lineNotes });
  });

  it("sin nada guardado abre un proyecto vacío en Foto y no guarda nada", async () => {
    renderApp("/imagen");
    await screen.findByRole("navigation", { name: "Fases del proyecto" });
    expect(screen.queryByText(/Abriendo/)).toBeNull();
    expect((await loadProject()).project).toBeFalsy();
  });
});

describe("tejer sin interrupciones", () => {
  it("cambiar el tema no desmonta Tejer: el cronómetro sigue y el dibujo se repinta", async () => {
    stubTokens();
    await saveProject("a", made(), true);
    renderApp("/imagen?paso=tejer");
    const drawing = (await screen.findByLabelText("Cuadrícula del patrón")) as HTMLCanvasElement;
    const calls = contexts.get(drawing)!.calls;
    fireEvent.click(screen.getByRole("button", { name: "Empezar" }));
    calls.length = 0;
    fireEvent.click(screen.getByRole("button", { name: "Más" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Más" }));
    fireEvent.click(sheet.getByRole("button", { name: "Modo oscuro" }));
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByLabelText("Cuadrícula del patrón")).toBe(drawing);
    expect(screen.getByRole("button", { name: "Pausar" })).toBeTruthy();
    await waitFor(() => expect(calls.map((c) => c.style)).toContain("dark--grid-line"));
  });
});
