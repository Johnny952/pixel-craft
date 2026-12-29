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
import { keepUnsaved } from "@/lib/crochet/unsaved";
import { renderApp } from "./app";
import { installFakeIndexedDB } from "./fake-indexeddb";
import { stubTokens } from "./stub-tokens";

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
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const start = () => screen.findByRole("heading", { name: "Empieza un tejido" });
const roundTitle = () => screen.findByRole("heading", { name: /^Vuelta \d+ de \d+$/ });

/** Abre ⋯ y devuelve lo que hay en la hoja. */
async function openMore() {
  click("Más");
  return within(await screen.findByRole("dialog"));
}

async function closeMore() {
  click("Cerrar");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

/** Cambia el nombre del tejido desde ⋯. */
async function rename(name: string) {
  const sheet = await openMore();
  fireEvent.change(sheet.getByRole("textbox", { name: "Nombre del tejido" }), {
    target: { value: name },
  });
  await closeMore();
}

/** El nombre con el que se ve el tejido abierto. */
const shownName = (name: string) => within(screen.getByRole("banner")).findByText(name);

/** Vuelve al menú y abre «Mis guardados», donde se importa, abre y elimina. */
async function savedWorks() {
  click("Volver al menú");
  fireEvent.click(await screen.findByRole("button", { name: /Mis guardados/ }));
  return within(await screen.findByRole("dialog"));
}

async function importWork(text: string) {
  const sheet = await savedWorks();
  const file = Object.assign(new File([text], "x.json"), { text: async () => text });
  fireEvent.change(sheet.getByLabelText("Importar archivo"), { target: { files: [file] } });
}

/** Se está editando por vueltas el tejido que se llama así. */
async function onRounds(name: string) {
  await waitFor(() =>
    expect(within(screen.getByRole("banner")).getByText(name)).toBeInTheDocument(),
  );
  expect(await roundTitle()).toBeInTheDocument();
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
    await roundTitle();
    click("Agregar");
    await waitFor(async () => expect(await roundTitle()).toHaveTextContent("Vuelta 12 de 12"));
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    expect(await roundTitle()).toHaveTextContent("de 11");
    fireEvent.keyDown(window, { key: "y", ctrlKey: true });
    expect(await roundTitle()).toHaveTextContent("de 12");
  });
});

describe("deshacer", () => {
  it("deshacer funciona en Inicio, Vueltas y Color y medida", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=vueltas");
    await roundTitle();
    click("Agregar");
    click("Agregar");

    click("Inicio");
    expect(await screen.findByText("13 vueltas")).toBeInTheDocument();
    click("Deshacer");
    expect(screen.getByText("12 vueltas")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "y", ctrlKey: true });
    expect(screen.getByText("13 vueltas")).toBeInTheDocument();

    click("Vueltas");
    await roundTitle();
    click("Deshacer");
    expect(await roundTitle()).toHaveTextContent("de 12");

    click("Color y medida");
    await screen.findByLabelText("Color");
    const color = () => screen.getByLabelText<HTMLInputElement>("Color");
    const before = color().value;
    fireEvent.change(color(), { target: { value: "#123456" } });
    click("Deshacer");
    expect(color().value).toBe(before);
    fireEvent.keyDown(window, { key: "y", ctrlKey: true });
    expect(color().value).toBe("#123456");
  });

  it("en el escritorio «Rehacer» se enciende cuando hay algo que rehacer, y lo rehace", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=vueltas");
    await roundTitle();
    const redo = () => screen.getByRole("button", { name: "Rehacer" });
    expect(redo()).toBeDisabled();
    click("Agregar");
    expect(redo()).toBeDisabled();
    click("Deshacer");
    expect(await roundTitle()).toHaveTextContent("de 11");
    expect(redo()).toBeEnabled();
    click("Rehacer");
    expect(await roundTitle()).toHaveTextContent("de 12");
    expect(redo()).toBeDisabled();
  });

  it("en el celular la cabecera solo ofrece «Deshacer»", async () => {
    const desk = window.matchMedia;
    vi.stubGlobal("matchMedia", (query: string) => ({ ...desk(query), matches: true }));
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=vueltas");
    await screen.findByRole("button", { name: "Deshacer" });
    expect(screen.queryByRole("button", { name: "Rehacer" })).toBeNull();
  });

  it.each([
    ["«Crear otro tejido»", "/tejidos?paso=inicio", "Volver al resumen"],
    ["«Nuevo» del menú", "/tejidos?paso=inicio&nuevo=true", "Volver al diseño"],
  ])("con el formulario de %s delante no toca el tejido anterior", async (_, url, back) => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { router } = await open("/tejidos?paso=vueltas");
    await roundTitle();
    click("Agregar");
    await act(() => router.navigate({ to: url }));
    if (!url.includes("nuevo")) click("Crear otro tejido");
    await start();
    expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Rehacer" })).toBeNull();
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    click(back);
    if (!url.includes("nuevo")) expect(screen.getByText("12 vueltas")).toBeInTheDocument();
    else expect(await roundTitle()).toHaveTextContent("de 12");
  });
});

describe("⋯", () => {
  it("no está sin un tejido abierto", async () => {
    await open();
    await start();
    expect(screen.queryByRole("button", { name: "Más" })).toBeNull();
  });

  it("ofrece el nombre, el archivo, el tema y la ayuda", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=vueltas");
    await roundTitle();
    const sheet = await openMore();
    expect(sheet.getByRole("textbox", { name: "Nombre del tejido" })).toHaveValue("Mantel");
    expect(sheet.getByRole("button", { name: "Exportar" })).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("button", { name: "Modo oscuro" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(sheet.getByRole("button", { name: "Modo claro" })).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("button", { name: "Ayuda" }));
    const help = await screen.findByRole("dialog", { name: "Cómo diseñar un tejido" });
    expect(help).toHaveClass("help-dialog");
    fireEvent.click(within(help).getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("con el almacenamiento bloqueado, exporta desde Inicio, Vueltas y Color y medida", async () => {
    db.fail.open = true;
    const exported = vi.spyOn(storage, "exportFabric").mockImplementation(() => {});
    await open();
    click("Crear tejido");
    await roundTitle();
    for (const step of ["Inicio", "Vueltas", "Color y medida"]) {
      click(step);
      expect(screen.getByRole("alert")).toHaveTextContent("Exporta el tejido");
      const sheet = await openMore();
      fireEvent.click(sheet.getByRole("button", { name: "Exportar" }));
      await closeMore();
    }
    expect(exported).toHaveBeenCalledTimes(3);
  });

  it("Color y medida no anuncia vueltas y puntos", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=medida");
    expect(await screen.findByLabelText("Color")).toBeInTheDocument();
    expect(screen.queryByText("Vueltas y puntos")).toBeNull();
  });
});

describe("crear", () => {
  it("muestra «Creando…» mientras guarda", async () => {
    await open();
    await start();
    click("Crear tejido");
    expect(screen.getByRole("button", { name: "Creando…" })).toBeDisabled();
    await onRounds("Mi nuevo tejido");
  });
});

describe("files", () => {
  it("imports what it exported, as another fabric", async () => {
    let exported = "";
    vi.spyOn(storage, "exportFabric").mockImplementation((f) => {
      exported = JSON.stringify(f);
    });
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=vueltas");
    await roundTitle();
    const sheet = await openMore();
    fireEvent.click(sheet.getByRole("button", { name: "Exportar" }));
    await closeMore();
    await rename("Otro");
    await importWork(exported);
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
    await open("/tejidos?paso=vueltas");
    await roundTitle();
    await importWork(text);
    await waitFor(() => expect(error).toHaveBeenCalledWith("El archivo no es un trabajo válido."));
    expect((await storage.listFabrics()).map((f) => f.name)).toEqual(["Mantel"]);
  });
});

describe("switching designs", () => {
  it("saves the current one before opening another", async () => {
    await storage.saveFabric("b", named("Carpeta"));
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=vueltas");
    await roundTitle();
    await rename("Mantel rojo");
    const sheet = await savedWorks();
    fireEvent.click(await sheet.findByRole("button", { name: "Abrir Carpeta" }));
    await onRounds("Carpeta");
    expect((await storage.listFabrics()).map((f) => f.name)).toContain("Mantel rojo");
  });

  it("asks when the current one cannot be saved, and stays if the answer is no", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=vueltas");
    await roundTitle();
    await rename("Mantel rojo");
    db.fail.commit = true;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    click("Inicio");
    fireEvent.click(await screen.findByRole("button", { name: "Crear otro tejido" }));
    click("Crear tejido");
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(confirm.mock.calls[0]![0]).toContain("No se pudo guardar «Mantel rojo»");
    // Sigue el formulario delante; al volver, el tejido anterior es el mismo.
    click("Volver al resumen");
    expect(await shownName("Mantel rojo")).toBeInTheDocument();
  });

  it("can come back from the start screen without losing the design", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?paso=inicio&nuevo=true");
    await start();
    click("Volver al diseño");
    await onRounds("Mantel");
  });

  it("deletes another fabric from the list after asking", async () => {
    await storage.saveFabric("b", named("Carpeta"));
    await storage.saveFabric("a", named("Mantel"), true);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await open("/tejidos?paso=vueltas");
    await roundTitle();
    const sheet = await savedWorks();
    fireEvent.click(await sheet.findByRole("button", { name: "Eliminar Carpeta" }));
    await waitFor(() => expect(sheet.queryByRole("button", { name: "Abrir Carpeta" })).toBeNull());
    expect(await storage.listFabrics()).toHaveLength(1);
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
    await open("/tejidos?paso=vueltas");
    await screen.findByRole("img");
    // Algo resaltado: un punto elegido en el diseño.
    tap(6, 8);
    for (const theme of ["light", "dark", "light"]) {
      if (theme === "dark" || document.documentElement.classList.contains("dark")) {
        const sheet = await openMore();
        fireEvent.click(
          sheet.getByRole("button", { name: theme === "dark" ? "Modo oscuro" : "Modo claro" }),
        );
        await closeMore();
      }
      await waitFor(() => {
        const styles = marksCalls().map((call) => call.style);
        expect(styles).toContain(theme + "--ring");
      });
      painted();
    }
  });

  // El tema elegido antes de entrar: el dibujo tiene que respetarlo desde el principio.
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

describe("tejer sin interrupciones", () => {
  it("cambiar el tema no desmonta Tejer: el cronómetro sigue y las marcas se repintan", async () => {
    stubTokens();
    await storage.saveFabric("a", sampleDoily(), true);
    await open("/tejidos?paso=tejer");
    const drawing = await screen.findByRole("img");
    click("Empezar");
    marksCalls().length = 0;
    const sheet = await openMore();
    fireEvent.click(sheet.getByRole("button", { name: "Modo oscuro" }));
    await closeMore();
    expect(screen.getByRole("img")).toBe(drawing);
    expect(screen.getByRole("button", { name: "Pausar" })).toBeInTheDocument();
    await waitFor(() => expect(marksCalls().map((call) => call.style)).toContain("dark--canvas"));
  });

  it.each([
    ["«Crear otro tejido»", "/tejidos?paso=inicio"],
    ["«Nuevo» del menú", "/tejidos?paso=inicio&nuevo=true"],
  ])("con el formulario de %s la cabecera dice «Tejido nuevo»", async (_, url) => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open(url);
    if (!url.includes("nuevo")) click("Crear otro tejido");
    await start();
    const header = within(screen.getByRole("banner"));
    expect(header.getByText("Tejido nuevo")).toBeInTheDocument();
    expect(header.queryByText("Mantel")).toBeNull();
  });
});

describe("the way to the patterns", () => {
  const grid = (name = "Mi manta") => ({ ...defaultProject(), name, layers: [] });
  // Lo importado abre en «Foto», donde el nombre está en la hoja «Más».
  const projectName = async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Más" }));
    return screen.findByRole("textbox", { name: "Nombre del proyecto" });
  };
  const projects = async () => (await listProjects()).map((p) => p.name).sort();
  const fabrics = async () => (await storage.listFabrics()).map((f) => f.name).sort();

  /** Vueltas, con el tejido ya en pantalla. */
  async function design() {
    const view = await open("/tejidos?paso=vueltas");
    await roundTitle();
    return view;
  }

  it("goes back to the menu, saving the change that was waiting", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { router } = await design();
    await rename("Mantel azul");
    click("Volver al menú");
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    await waitFor(async () => expect(await fabrics()).toEqual(["Mantel azul"]));
  });

  it("keeps a change made after leaving was accepted", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { unmount } = await design();
    await rename("Mantel azul");
    unmount();
    await design();
    expect(await shownName("Mantel azul")).toBeInTheDocument();
    await waitFor(async () => expect(await fabrics()).toEqual(["Mantel azul"]));
  });

  it("keeps that change also when the browser has no room for the emergency copy", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { unmount } = await design();
    await rename("Mantel azul");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    unmount();
    await waitFor(async () => expect(await fabrics()).toEqual(["Mantel azul"]));
  });

  it("asks before leaving with changes that cannot be saved", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { router } = await design();
    await rename("Otro");
    db.fail.commit = true;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    click("Volver al menú");
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringContaining("«Otro»")));
    expect(router.state.location.pathname).toBe("/tejidos");
    expect(await shownName("Otro")).toBeInTheDocument();
    // Cuando vuelve a poder guardar, sale sin preguntar.
    db.fail.commit = false;
    click("Volver al menú");
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(await fabrics()).toEqual(["Otro"]);
  });

  it("importar abre el modo del archivo", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    // Another project was open, and has changes that were not saved when its page closed.
    await saveProject("old", grid("Bufanda"), true);
    keepUnsaved("old", grid("Bufanda"), grid("Bufanda azul"));
    const { router, unmount } = await design();
    await rename("Mantel azul");
    const file = grid();
    file.compile = { ...file.compile, autoPalette: true };
    await importWork(JSON.stringify(file));
    await screen.findByRole("button", { name: "Más" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await projectName()).toHaveValue("Mi manta");
    expect(router.state.location.pathname).toBe("/imagen");
    expect(router.state.location.search).toEqual({ paso: "foto" });
    expect(await fabrics()).toEqual(["Mantel azul"]);
    // El menú, por donde ahora se importa, recupera lo que no se había guardado.
    expect(await projects()).toEqual(["Bufanda azul", "Mi manta"]);
    unmount(); // whatever the page changed on arrival is saved now
    await act(async () => {});
    expect((await loadProject()).project?.compile.autoPalette).toBe(true);
  });

  it("shows the pattern even if a project of the first versions is still to be moved", async () => {
    db.seed("current", grid("De antes"));
    await storage.saveFabric("a", named("Mantel"), true);
    await design();
    await importWork(JSON.stringify(grid()));
    expect(await projectName()).toHaveValue("Mi manta");
    expect(await projects()).toEqual(["De antes", "Mi manta"]);
  });
});

describe("el asistente en la dirección", () => {
  it("«Nuevo» no crea nada hasta tocar Crear, y deja volver", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { router } = await open("/tejidos?paso=inicio&nuevo=true");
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
