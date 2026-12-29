import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { defaultProject } from "@/lib/crochet/defaults";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { expand } from "@/lib/crochet/fabric/expand";
import { layoutFabric } from "@/lib/crochet/fabric/layout";
import * as storage from "@/lib/crochet/fabric/storage";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { listProjects, loadProject, saveProject } from "@/lib/crochet/storage";
import { keepUnsaved, readUnsaved } from "@/lib/crochet/unsaved";
import { renderApp } from "./app";
import { installFakeIndexedDB } from "./fake-indexeddb";

vi.mock("@/components/crochet/Composer", () => ({ Composer: () => <p>Lienzo</p> }));

let db: ReturnType<typeof installFakeIndexedDB>;
let contexts: ReturnType<typeof stubCanvas>;
beforeEach(() => {
  db = installFakeIndexedDB();
  localStorage.clear();
  contexts = stubCanvas();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove("dark");
});

async function open(url = "/tejidos") {
  const { router, ...view } = renderApp(url);
  await screen.findByRole("banner");
  await waitFor(() => expect(screen.queryByText("Abriendo tu taller…")).toBeNull());
  return { ...view, router };
}

const named = (name: string): Fabric => ({ ...sampleDoily(), name });
const nameField = () => screen.findByRole("textbox", { name: "Nombre del tejido" });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const start = () => screen.findByRole("heading", { name: "Empieza un tejido" });
/** La pantalla con el nombre, «Nuevo», «Importar» y el diseñador. */
const DESIGN = "/tejidos?paso=medida";
const roundTitle = () => screen.findByRole("button", { name: /^Vuelta \d+ de \d+$/ });

/** Se está editando por vueltas el tejido que se llama así. */
async function onRounds(name: string) {
  await waitFor(() =>
    expect(within(screen.getByRole("banner")).getByText(name)).toBeInTheDocument(),
  );
  expect(await roundTitle()).toBeInTheDocument();
}

function choose(container: HTMLElement, text: string) {
  const file = Object.assign(new File([text], "x.json"), { text: async () => text });
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
}

describe("/tejidos", () => {
  it("opens on the start screen without data, and creates a fabric there", async () => {
    const { router } = await open();
    expect(await start()).toBeInTheDocument();
    click("Crear tejido");
    await onRounds("Mi nuevo tejido");
    expect(router.state.location.search).toEqual({ paso: "vueltas" });
    expect(await storage.listFabrics()).toHaveLength(1);
  });

  it("opens on the saved design", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open();
    await onRounds("Mantel");
    expect(await roundTitle()).toHaveTextContent("Vuelta 11 de 11");
  });

  it("opens the rounds when the address asks for a step that does not exist", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=nada");
    await onRounds("Mantel");
    expect(screen.getByRole("button", { name: "Vueltas" })).toHaveAttribute("aria-current", "step");
  });

  it("goes from one step to the other through the address", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { router } = await open("/tejidos?paso=vueltas");
    await onRounds("Mantel");
    click("Tejer");
    expect(await screen.findByRole("button", { name: /^Siguiente/ })).toBeInTheDocument();
    // Tejer no tiene fila de pasos: se vuelve con «Volver a cambiar el diseño».
    expect(screen.queryByRole("button", { name: /Tejer/ })).not.toBeInTheDocument();
    click("Diseñar");
    await onRounds("Mantel");
    expect(router.state.location.search).toEqual({ paso: "vueltas" });
  });

  it("sin tejido, Vueltas, Color y medida y Tejer están apagados: «Primero crea tu tejido.»", async () => {
    const { router } = await open();
    await start();
    for (const name of ["Vueltas", "Color y medida", "Tejer"]) {
      click(name);
      expect(screen.getByText("Primero crea tu tejido.")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Empieza un tejido" })).toBeInTheDocument();
    }
    expect(router.state.location.search).toEqual({});
  });

  it.each(["vueltas", "medida", "tejer"])("sin tejido, el paso %s cae en Inicio", async (paso) => {
    await open(`/tejidos?paso=${paso}`);
    expect(await start()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Inicio" })).toHaveAttribute("aria-current", "step");
  });

  it("«Crear otro tejido» no toca el que estaba abierto", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const before = await storage.openFabric("a");
    const { router } = await open("/tejidos?paso=inicio");
    click("Crear otro tejido");
    click("Crear tejido");
    await onRounds("Mi nuevo tejido");
    expect(router.state.location.search).toEqual({ paso: "vueltas" });
    const names = (await storage.listFabrics()).map((f) => f.name);
    expect(names.sort()).toEqual(["Mantel", "Mi nuevo tejido"]);
    expect((await storage.openFabric("a"))?.rounds).toEqual(before?.rounds);
  });

  it("en Vueltas, Ctrl+Z deshace y Ctrl+Y rehace", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=vueltas");
    fireEvent.click(await roundTitle());
    fireEvent.click(await screen.findByRole("button", { name: "Agregar" }));
    await waitFor(async () => expect(await roundTitle()).toHaveTextContent("Vuelta 12 de 12"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    expect(await roundTitle()).toHaveTextContent("de 11");
    fireEvent.keyDown(window, { key: "y", ctrlKey: true });
    expect(await roundTitle()).toHaveTextContent("de 12");
  });
});

describe("files", () => {
  it("imports what it exported, as another fabric", async () => {
    let exported = "";
    vi.spyOn(storage, "exportFabric").mockImplementation((f) => {
      exported = JSON.stringify(f);
    });
    await storage.saveFabric("a", named("Mantel"), true);
    const { container } = await open(DESIGN);
    await nameField();
    click("Exportar");
    fireEvent.change(await nameField(), { target: { value: "Otro" } });
    choose(container, exported);
    await onRounds("Mantel");
    const names = (await storage.listFabrics()).map((f) => f.name);
    expect(names.sort()).toEqual(["Mantel", "Otro"]);
  });

  it.each([
    ["a damaged file", "{ roto"],
    ["a damaged fabric", JSON.stringify({ ...sampleDoily(), rounds: [] })],
  ])("refuses %s and keeps the design", async (_, text) => {
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    await storage.saveFabric("a", named("Mantel"), true);
    const { container } = await open(DESIGN);
    await nameField();
    choose(container, text);
    await waitFor(() => expect(error).toHaveBeenCalledWith("El archivo no es un tejido válido."));
    expect(await nameField()).toHaveValue("Mantel");
    expect(await storage.listFabrics()).toHaveLength(1);
  });
});

describe("switching designs", () => {
  it("saves the current one before opening another", async () => {
    await storage.saveFabric("b", named("Carpeta"));
    await storage.saveFabric("a", named("Mantel"), true);
    await open(DESIGN);
    fireEvent.change(await nameField(), { target: { value: "Mantel rojo" } });
    click("Mis tejidos");
    fireEvent.click(await screen.findByRole("button", { name: "Abrir Carpeta" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await onRounds("Carpeta");
    expect((await storage.listFabrics()).map((f) => f.name)).toContain("Mantel rojo");
  });

  it("asks when the current one cannot be saved, and stays if the answer is no", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open(DESIGN);
    fireEvent.change(await nameField(), { target: { value: "Mantel rojo" } });
    db.fail.commit = true;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    click("Nuevo");
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(confirm.mock.calls[0]![0]).toContain("No se pudo guardar «Mantel rojo»");
    expect(await nameField()).toHaveValue("Mantel rojo");
  });

  it("can come back from the start screen without losing the design", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open(DESIGN);
    await nameField();
    click("Nuevo");
    await start();
    click("Volver al diseño");
    await onRounds("Mantel");
  });

  it("deletes another fabric from the list after asking", async () => {
    await storage.saveFabric("b", named("Carpeta"));
    await storage.saveFabric("a", named("Mantel"), true);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await open(DESIGN);
    await nameField();
    click("Mis tejidos");
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar Carpeta" }));
    await waitFor(() => expect(screen.queryByText("Carpeta")).toBeNull());
    expect(await storage.listFabrics()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Eliminar Mantel" })).toBeNull();
  });
});

describe("a fabric that could not be read", () => {
  it("offers a copy before discarding it", async () => {
    db.seed("tejidos:unreadable", [{ roto: true }]);
    const download = vi.spyOn(storage, "downloadUnreadableFabrics").mockResolvedValue();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await open();
    expect(await screen.findByRole("alert")).toHaveTextContent("no se pudo leer");
    click("Descargar copia");
    expect(download).toHaveBeenCalled();
    click("Descartar");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    confirm.mockReturnValue(true);
    click("Descartar");
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});

it("warns when the browser storage cannot be opened", async () => {
  db.fail.open = true;
  await open();
  expect(await screen.findByRole("alert")).toHaveTextContent("Tus cambios no se están guardando");
});

describe("storage alerts while knitting", () => {
  const knitting = () => screen.findByRole("button", { name: /^Siguiente/ });

  it("says that nothing is being saved", async () => {
    db.fail.open = true;
    const { router } = await open();
    click("Crear tejido");
    await roundTitle();
    await act(() => router.navigate({ to: "/tejidos", search: { paso: "tejer" } }));
    await knitting();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tus cambios no se están guardando. No pudimos abrir el almacenamiento de este navegador. Exporta el tejido antes de cerrar y recarga la página para volver a intentarlo.",
    );
  });

  it("offers the unreadable fabric, to download or discard", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    db.seed("tejidos:unreadable", [{ roto: true }]);
    const download = vi.spyOn(storage, "downloadUnreadableFabrics").mockResolvedValue();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await open("/tejidos?paso=tejer");
    await knitting();
    expect(screen.getByRole("alert")).toHaveTextContent("Un tejido guardado no se pudo leer.");
    click("Descargar copia");
    expect(download).toHaveBeenCalled();
    click("Descartar");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    confirm.mockReturnValue(true);
    click("Descartar");
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(db.read("tejidos:unreadable")).toBeUndefined();
  });
});

/** Los colores del tema, con un valor que dice de cuál vienen. */
function stubTokens() {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
    const style = real(element, pseudo);
    if (element === document.documentElement) {
      const read = style.getPropertyValue.bind(style);
      style.getPropertyValue = (name) => {
        if (!name.startsWith("--")) return read(name);
        return `${document.documentElement.classList.contains("dark") ? "dark" : "light"}${name}`;
      };
    }
    return style;
  });
}

/** Elige un punto con un toque sobre el dibujo. */
function tap(round: number, position: number) {
  const fabric = sampleDoily();
  const l = layoutFabric(fabric, expand(fabric));
  const box = l.boxes.find((b) => b.round === round && b.position === position)!;
  const canvas = screen.getByRole("img");
  const rect = { left: 0, top: 0, width: 2400, height: 2400 };
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(rect as DOMRect);
  const at = {
    clientX: ((box.foot[0] + box.head[0]) / 2 / l.width) * rect.width,
    clientY: ((box.foot[1] + box.head[1]) / 2 / l.height) * rect.height,
  };
  fireEvent.pointerDown(canvas, at);
  fireEvent.pointerUp(canvas, at);
}

/** Con qué colores se pintó sobre el tejido desde la última vez que se preguntó. */
function painted() {
  return marksCalls()
    .splice(0)
    .map((call) => call.style);
}

/** Lo pedido al lienzo de las marcas, el que va sobre el dibujo. */
function marksCalls() {
  return contexts.get(screen.getByRole("img").nextElementSibling as HTMLCanvasElement)!.calls;
}

describe("the colours of the marks", () => {
  it("follow the theme in «Diseñar»", async () => {
    stubTokens();
    await storage.saveFabric("a", sampleDoily(), true);
    await open(DESIGN);
    await screen.findByRole("img");
    // Algo resaltado: un punto elegido en el diseño.
    tap(6, 8);
    for (const theme of ["light", "dark", "light"]) {
      if (theme === "dark") click("Modo oscuro");
      else if (document.documentElement.classList.contains("dark")) click("Modo claro");
      await waitFor(() => {
        const styles = marksCalls().map((call) => call.style);
        expect(styles).toContain(theme + "--ring");
      });
      painted();
    }
  });

  // Tejer no tiene botón de tema: llega elegido y el dibujo tiene que respetarlo.
  it("use the stored theme in «Tejer»", async () => {
    stubTokens();
    localStorage.setItem("punto-theme", "dark");
    await storage.saveFabric("a", sampleDoily(), true);
    await open("/tejidos?paso=tejer");
    await screen.findByRole("img");
    click(/^Siguiente/);
    await waitFor(() => {
      const styles = marksCalls().map((call) => call.style);
      expect(styles).toContain("dark--primary");
      expect(styles).toContain("dark--canvas");
    });
    localStorage.removeItem("punto-theme");
    document.documentElement.classList.remove("dark");
  });
});

describe("the way to the patterns", () => {
  const grid = (name = "Mi manta") => ({ ...defaultProject(), name, layers: [] });
  const projectName = () => screen.findByRole("textbox", { name: "Nombre del proyecto" });
  const projects = async () => (await listProjects()).map((p) => p.name).sort();
  const fabrics = async () => (await storage.listFabrics()).map((f) => f.name).sort();

  it("links to them from the header, saving the change that was waiting", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open(DESIGN);
    fireEvent.change(await nameField(), { target: { value: "Mantel azul" } });
    const link = screen.getByRole("link", { name: "Patrones" });
    expect(link).toHaveAttribute("href", "/imagen");
    fireEvent.click(link);
    await screen.findByRole("heading", { name: "¿Con qué quieres empezar?" });
    expect(await fabrics()).toEqual(["Mantel azul"]);
  });

  it("keeps a change made after leaving was accepted", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { unmount } = await open(DESIGN);
    fireEvent.change(await nameField(), { target: { value: "Mantel azul" } });
    unmount();
    await open(DESIGN);
    expect(await nameField()).toHaveValue("Mantel azul");
    await waitFor(async () => expect(await fabrics()).toEqual(["Mantel azul"]));
  });

  it("keeps that change also when the browser has no room for the emergency copy", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { unmount } = await open(DESIGN);
    fireEvent.change(await nameField(), { target: { value: "Mantel azul" } });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    unmount();
    await waitFor(async () => expect(await fabrics()).toEqual(["Mantel azul"]));
  });

  it("asks before leaving with changes that cannot be saved", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { router } = await open(DESIGN);
    fireEvent.change(await nameField(), { target: { value: "Otro" } });
    db.fail.commit = true;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("link", { name: "Patrones" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringContaining("«Otro»")));
    expect(router.state.location.pathname).toBe("/tejidos");
    expect(await nameField()).toHaveValue("Otro");
  });

  it("importar abre el modo del archivo", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    // Another project was open, and has changes that were not saved when its page closed.
    await saveProject("old", grid("Bufanda"), true);
    keepUnsaved("old", grid("Bufanda"), grid("Bufanda azul"));
    const { container, router, unmount } = await open(DESIGN);
    fireEvent.change(await nameField(), { target: { value: "Mantel azul" } });
    const file = grid();
    file.compile = { ...file.compile, autoPalette: true };
    choose(container, JSON.stringify(file));
    expect(await projectName()).toHaveValue("Mi manta");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.state.location.pathname).toBe("/imagen");
    expect(router.state.location.search).toEqual({ paso: "foto" });
    expect(await fabrics()).toEqual(["Mantel azul"]);
    expect(await projects()).toEqual(["Bufanda", "Mi manta"]);
    expect(readUnsaved("old")).not.toBeNull();
    unmount(); // whatever the page changed on arrival is saved now
    await act(async () => {});
    expect((await loadProject()).project?.compile.autoPalette).toBe(true);
  });

  it("shows the pattern even if a project of the first versions is still to be moved", async () => {
    db.seed("current", grid("De antes"));
    await storage.saveFabric("a", named("Mantel"), true);
    const { container } = await open(DESIGN);
    choose(container, JSON.stringify(grid()));
    expect(await projectName()).toHaveValue("Mi manta");
    expect(await projects()).toEqual(["De antes", "Mi manta"]);
  });

  it("no cambia de modo si no puede guardar lo abierto", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { container, router } = await open(DESIGN);
    fireEvent.change(await nameField(), { target: { value: "Otro" } });
    db.fail.commit = true;
    const error = vi.spyOn(toast, "error");
    const confirm = vi.spyOn(window, "confirm");
    choose(container, JSON.stringify(grid()));
    await waitFor(() => expect(error).toHaveBeenCalledTimes(1));
    expect(confirm).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/tejidos");
    db.fail.commit = false;
    expect(await projects()).toEqual([]);
    choose(container, JSON.stringify(grid()));
    expect(await projectName()).toHaveValue("Mi manta");
    expect(await fabrics()).toEqual(["Otro"]);
  });
});

describe("el asistente en la dirección", () => {
  it("«Nuevo» no crea nada hasta tocar Crear, y deja volver", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { router } = await open(DESIGN);
    await nameField();
    click("Nuevo");
    await start();
    expect(router.state.location.search).toEqual({ paso: "inicio", nuevo: true });
    click("Volver al diseño");
    await onRounds("Mantel");
    expect(router.state.location.search).toEqual({ paso: "vueltas" });
    expect(await storage.listFabrics()).toHaveLength(1);
  });

  it("cada cambio de paso se recuerda en lo guardado", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=medida");
    await waitFor(async () => expect((await storage.listFabrics())[0]?.step).toBe("medida"));
  });
});
