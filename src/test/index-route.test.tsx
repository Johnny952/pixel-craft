import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { defaultProject, NEW_PROJECT_NAME } from "@/lib/crochet/defaults";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { fabricUnsaved, listFabrics, loadFabric, saveFabric } from "@/lib/crochet/fabric/storage";
import * as storage from "@/lib/crochet/storage";
import { listProjects, loadProject, saveProject } from "@/lib/crochet/storage";
import type { Project } from "@/lib/crochet/types";
import { renderApp } from "./app";
import knitSeed from "../../scripts/phone-seeds/knit-image.json";
import { installFakeIndexedDB } from "./fake-indexeddb";

vi.mock("@/components/crochet/Composer", () => ({ Composer: () => <p>Lienzo</p> }));
// jsdom does not decode images: a file whose content is "broken" stands for a damaged one.
vi.mock("@/lib/crochet/render", async (original) => ({
  ...(await original<typeof import("@/lib/crochet/render")>()),
  loadImage: async (src: string) => {
    if (atob(src.split(",")[1] ?? "") === "broken") throw new Error("decode");
    return { naturalWidth: 10, naturalHeight: 10 };
  },
}));

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(() => {
  db = installFakeIndexedDB();
  localStorage.clear();
  stubCanvas();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openApp(url = "/imagen?paso=retoques") {
  const { router, ...view } = renderApp(url);
  // La primera visita tiene la barra con «Mis proyectos»; un paso abierto, el botón «Más».
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Más" }) ?? screen.queryByText("Mis proyectos"),
    ).toBeTruthy(),
  );
  await waitFor(() => expect(screen.queryByText("Abriendo tu taller…")).toBeNull());
  return { ...view, router };
}
async function openExample() {
  const view = await openApp();
  fireEvent.click(screen.getByRole("button", { name: "Probar con el ejemplo" }));
  await screen.findByRole("button", { name: "Más" });
  return view;
}
/** El nombre y las acciones del proyecto están en la hoja «Más». */
async function openMore() {
  fireEvent.click(await screen.findByRole("button", { name: "Más" }));
  return screen.findByRole("dialog", { name: "Más" });
}
async function closeMore() {
  fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}
/** Abre la hoja, que queda abierta, y da su campo de nombre. */
async function nameInMore() {
  await openMore();
  return screen.getByLabelText<HTMLInputElement>("Nombre del proyecto");
}
async function rename(value: string) {
  fireEvent.change(await nameInMore(), { target: { value } });
  await closeMore();
}
async function shownName() {
  const { value } = await nameInMore();
  await closeMore();
  return value;
}
/** El campo de la hoja ya abierta. */
const name = () => screen.getByLabelText<HTMLInputElement>("Nombre del proyecto");
/** En la primera visita «Mis proyectos» está en la barra; con un proyecto abierto, en «Más». */
async function openProjects() {
  if (screen.queryByRole("button", { name: "Más" })) await openMore();
  fireEvent.click(screen.getByRole("button", { name: "Mis proyectos" }));
}
const stored = () => ({ ...defaultProject(), name: "Mi manta", layers: [] });
const names = async () => (await listProjects()).map((p) => p.name).sort();

describe("project page", () => {
  it("an import adds a project and keeps the current one", async () => {
    await saveProject("a", stored());
    const { container } = await openApp();
    const text = JSON.stringify({ ...stored(), name: "Otro" });
    const file = new File([text], "otro.json");
    if (!file.text) file.text = async () => text;
    const confirm = vi.spyOn(window, "confirm");
    fireEvent.change(container.querySelector('input[accept*="json"]')!, { target: { files: [file] } });
    expect((await nameInMore()).value).toBe("Otro");
    expect(confirm).not.toHaveBeenCalled();
    expect(await names()).toEqual(["Mi manta", "Otro"]);
  });
  it("a new project keeps the current one, with its last changes", async () => {
    await saveProject("a", stored());
    await openApp();
    fireEvent.change(await nameInMore(), { target: { value: "Manta azul" } });
    const create = screen.getByRole("button", { name: "Nuevo" });
    fireEvent.click(create);
    fireEvent.click(create); // a double click adds only one
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await nameInMore()).value).toBe(NEW_PROJECT_NAME);
    expect(await names()).toEqual(["Manta azul", NEW_PROJECT_NAME].sort());
  });
  it("warns before leaving a project that could not be saved", async () => {
    await openExample();
    fireEvent.change(await nameInMore(), { target: { value: "Bufanda" } });
    db.fail.commit = true;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Nuevo" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringContaining("«Bufanda»")));
    await act(async () => {});
    expect(await shownName()).toBe("Bufanda");
  });
  it("lists the saved projects and opens another one", async () => {
    await saveProject("a", stored());
    await saveProject("b", { ...stored(), name: "Gorro" });
    await openApp();
    await openProjects();
    expect(await screen.findByText("Abierto")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir Gorro" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await shownName()).toBe("Gorro");
  });
  it("deletes a project only after confirming, and never the open one", async () => {
    await saveProject("a", stored());
    await saveProject("b", { ...stored(), name: "Gorro" });
    await openApp();
    await openProjects();
    const remove = await screen.findByRole("button", { name: "Eliminar Gorro" });
    expect(screen.queryByRole("button", { name: "Eliminar Mi manta" })).toBeNull();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(remove);
    await act(async () => {});
    expect(await names()).toEqual(["Gorro", "Mi manta"]);
    confirm.mockReturnValue(true);
    fireEvent.click(remove);
    await waitFor(() => expect(screen.queryByText("Gorro")).toBeNull());
    expect(await names()).toEqual(["Mi manta"]);
  });
  it("tells an empty list from one that could not be read", async () => {
    await openApp();
    await openProjects();
    expect(await screen.findByText(/Todavía no hay proyectos guardados/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    db.fail.open = true;
    await openProjects();
    expect(await screen.findByText(/No pudimos leer tus proyectos/)).toBeTruthy();
  });
  it("offers the unreadable project instead of hiding it", async () => {
    db.seed("current", { broken: true });
    await openApp();
    expect(screen.getByRole("alert")).toHaveTextContent("no se pudo leer");
    expect(screen.getByText("Descargar copia")).toBeTruthy();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByText("Descartar"));
    expect(db.read("unreadable")).toEqual([{ broken: true }]);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByText("Descartar"));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(db.read("unreadable")).toBeUndefined();
  });
  it("says so when the browser does not let it save", async () => {
    db.fail.open = true;
    await openExample();
    expect(screen.getByRole("img", { name: "Sin guardar" })).toBeTruthy();
    expect(screen.getByRole("alert")).toHaveTextContent("Exporta");
  });
  it("says so when a save fails", async () => {
    await openExample();
    db.fail.commit = true;
    fireEvent.change(await nameInMore(), { target: { value: "Bufanda" } });
    await closeMore(); // la hoja abierta tapa la barra
    expect(
      await screen.findByRole("img", { name: "No se pudo guardar" }, { timeout: 2000 }),
    ).toBeTruthy();
  });
  it("limits the project name to what can be saved", async () => {
    await openExample();
    expect(await nameInMore()).toHaveAttribute("maxlength", "200");
  });
});

describe("storage alerts while knitting", () => {
  const knitting = () => screen.findByRole("button", { name: /^Siguiente/ });
  const patterned = () => structuredClone(knitSeed) as unknown as Project;
  beforeEach(() => {
    stubCanvas();
  });

  it("says that nothing is being saved", async () => {
    db.fail.open = true;
    const { container, router } = await openApp();
    const text = JSON.stringify(patterned());
    const file = new File([text], "muestra.json");
    if (!file.text) file.text = async () => text;
    fireEvent.change(container.querySelector('input[accept*="json"]')!, { target: { files: [file] } });
    await screen.findByRole("button", { name: "Más" });
    await act(() => router.navigate({ to: "/imagen", search: { paso: "tejer" } }));
    await knitting();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tus cambios no se están guardando. No pudimos abrir el almacenamiento de este navegador. Exporta el proyecto antes de cerrar y recarga la página para volver a intentarlo.",
    );
  });

  it("offers the unreadable project, to download or discard", async () => {
    await saveProject("a", patterned());
    db.seed("unreadable", [{ broken: true }]);
    const download = vi.spyOn(storage, "downloadUnreadable").mockImplementation(() => {});
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await openApp("/imagen?paso=tejer");
    await knitting();
    expect(screen.getByRole("alert")).toHaveTextContent("Un proyecto guardado no se pudo leer.");
    fireEvent.click(screen.getByRole("button", { name: "Descargar copia" }));
    expect(download).toHaveBeenCalledWith([{ broken: true }]);
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(db.read("unreadable")).toEqual([{ broken: true }]);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(db.read("unreadable")).toBeUndefined();
  });

  it("warns also when there is no pattern to knit", async () => {
    await saveProject("a", { ...stored(), pattern: null });
    db.seed("unreadable", [{ broken: true }]);
    await openApp("/imagen?paso=tejer");
    await screen.findByText("Tu tejido empieza con un patrón");
    expect(screen.getByRole("alert")).toHaveTextContent("no se pudo leer");
  });
});

describe("first visit", () => {
  const choice = () => screen.queryByRole("heading", { name: "¿Con qué quieres empezar?" });
  const photo = (file: string, content = "ok") => new File([content], file, { type: "image/png" });
  const pick = (files: File[]) =>
    fireEvent.change(document.querySelector('input[type="file"][accept*="image/png"]')!, {
      target: { files },
    });
  const layers = async () => (await loadProject()).project?.layers.map((l) => l.name);

  it("asks what to start with and stores nothing until then", async () => {
    await openApp();
    expect(choice()).toBeTruthy();
    expect(screen.queryByLabelText("Nombre del proyecto")).toBeNull();
    expect(screen.queryByText("Exportar proyecto")).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Fases del proyecto" })).toBeNull();
    expect(await names()).toEqual([]);
  });
  it("does not ask when there is a saved project", async () => {
    await saveProject("a", stored());
    await openApp();
    expect(choice()).toBeNull();
    expect(await shownName()).toBe("Mi manta");
  });
  it("asks before showing any phase", async () => {
    await openApp("/imagen?paso=tejer");
    expect(choice()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Probar con el ejemplo" }));
    expect(await screen.findByTestId("photo-surface")).toBeTruthy();
  });
  it("keeps the chosen example for the next visit", async () => {
    await openExample();
    expect(await names()).toEqual([defaultProject().name]);
    cleanup();
    await openApp();
    expect(choice()).toBeNull();
    expect(await shownName()).toBe(defaultProject().name);
  });
  it("starts an own project with the chosen photos", async () => {
    await openApp("/imagen?paso=colores");
    pick([photo("gato.png"), photo("perro.png")]);
    expect(await screen.findByTestId("photo-surface")).toBeTruthy();
    expect((await nameInMore()).value).toBe(NEW_PROJECT_NAME);
    await waitFor(async () => expect(await layers()).toEqual(["gato.png", "perro.png"]), {
      timeout: 2000,
    });
  });
  it("accepts a dropped photo", async () => {
    await openApp();
    fireEvent.drop(screen.getByText(/arrástrala aquí/), {
      dataTransfer: { files: [photo("gato.png")] },
    });
    expect((await nameInMore()).value).toBe(NEW_PROJECT_NAME);
  });
  it("keeps asking when the photo cannot be read", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    await openApp();
    pick([photo("rota.png", "broken")]);
    await waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringContaining("rota.png")));
    expect(choice()).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Subir mi foto" })).toBeEnabled(),
    );
  });
  it("keeps asking when the example cannot be stored", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    await openApp();
    db.fail.commit = true;
    fireEvent.click(screen.getByRole("button", { name: "Probar con el ejemplo" }));
    await waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringContaining("ejemplo")));
    expect(choice()).toBeTruthy();
  });
  it("can start from an empty project instead", async () => {
    await openApp();
    fireEvent.click(screen.getByText("Nuevo"));
    expect((await nameInMore()).value).toBe(NEW_PROJECT_NAME);
    expect(choice()).toBeNull();
  });
});

describe("the way to the fabrics", () => {
  beforeEach(() => {
    stubCanvas();
  });
  const doily = (name = "Mantel") => ({ ...sampleDoily(), name });
  const choose = (container: HTMLElement, text: string) => {
    const file = Object.assign(new File([text], "x.json"), { text: async () => text });
    fireEvent.change(container.querySelector('input[accept*="json"]')!, {
      target: { files: [file] },
    });
  };
  /** La barra del modo de tejidos dice cuál está abierto. */
  const openedFabric = (name: string) =>
    waitFor(() => expect(within(screen.getByRole("banner")).getByText(name)).toBeInTheDocument());

  it("links to them from the header", async () => {
    await openApp();
    expect(screen.getByRole("link", { name: "Tejidos" })).toHaveAttribute("href", "/tejidos");
  });
  it("los ofrece también desde «Más»", async () => {
    await saveProject("a", stored());
    const { router } = await openApp();
    await openMore();
    fireEvent.click(screen.getByRole("button", { name: "Tejidos" }));
    await screen.findByRole("heading", { name: "Empieza un tejido" });
    expect(router.state.location.pathname).toBe("/tejidos");
  });
  it("offers them as the third way to start", async () => {
    const { router } = await openApp();
    const options = screen.getAllByRole("heading", { level: 2 });
    expect(options).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Diseñar un tejido" }));
    expect(await screen.findByRole("heading", { name: "Empieza un tejido" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/tejidos");
    expect(await names()).toEqual([]);
  });
  it("saves the change that was waiting when the link is followed", async () => {
    await saveProject("a", stored());
    await openApp();
    fireEvent.change(await nameInMore(), { target: { value: "Manta azul" } });
    fireEvent.click(screen.getByRole("button", { name: "Tejidos" }));
    await screen.findByRole("heading", { name: "Empieza un tejido" });
    expect(await names()).toEqual(["Manta azul"]);
  });
  it("keeps a change made after leaving was accepted", async () => {
    await saveProject("a", stored());
    const { unmount } = await openApp();
    fireEvent.change(await nameInMore(), { target: { value: "Manta azul" } });
    unmount();
    await openApp();
    await waitFor(async () => expect((await listProjects())[0]?.name).toBe("Manta azul"));
    expect(await shownName()).toBe("Manta azul");
    await waitFor(async () => expect(await names()).toEqual(["Manta azul"]));
  });
  it("keeps that change also when the browser has no room for the emergency copy", async () => {
    await saveProject("a", stored());
    const { unmount } = await openApp();
    fireEvent.change(await nameInMore(), { target: { value: "Manta azul" } });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    unmount();
    await waitFor(async () => expect(await names()).toEqual(["Manta azul"]));
  });
  it("asks before leaving through the link with changes that cannot be saved", async () => {
    await saveProject("a", stored());
    const { router } = await openApp();
    fireEvent.change(await nameInMore(), { target: { value: "Bufanda" } });
    db.fail.commit = true;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Tejidos" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringContaining("«Bufanda»")));
    await act(async () => {});
    expect(router.state.location.pathname).toBe("/imagen");
    expect(await shownName()).toBe("Bufanda");
  });
  it("importar abre el modo del archivo", async () => {
    await saveProject("a", stored());
    // Another fabric was open, and has changes that were not saved when its page closed.
    await saveFabric("old", doily("Tapete"), true);
    fabricUnsaved.keep("old", doily("Tapete"), doily("Tapete azul"));
    const { container, router } = await openApp();
    await rename("Manta azul");
    choose(container, JSON.stringify(doily()));
    await openedFabric("Mantel");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.state.location.pathname).toBe("/tejidos");
    expect(router.state.location.search).toEqual({ paso: "vueltas" });
    expect(await names()).toEqual(["Manta azul"]);
    expect((await listFabrics()).map((f) => f.name).sort()).toEqual(["Mantel", "Tapete"]);
    expect(fabricUnsaved.read("old")).not.toBeNull();
  });
  it("importar un tejido abre su modo también en la primera visita", async () => {
    const { container } = await openApp();
    choose(container, JSON.stringify(doily()));
    await openedFabric("Mantel");
    expect(await names()).toEqual([]);
  });
  it("no cambia de modo si no puede guardar lo abierto", async () => {
    await saveProject("a", stored());
    const { container, router } = await openApp();
    fireEvent.change(await nameInMore(), { target: { value: "Bufanda" } });
    db.fail.commit = true;
    await closeMore();
    const error = vi.spyOn(toast, "error");
    const confirm = vi.spyOn(window, "confirm");
    choose(container, JSON.stringify(doily()));
    await waitFor(() => expect(error).toHaveBeenCalledTimes(1));
    expect(confirm).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/imagen");
    expect(await shownName()).toBe("Bufanda");
    db.fail.commit = false;
    expect((await loadFabric()).fabric).toBeNull();
    choose(container, JSON.stringify(doily()));
    await openedFabric("Mantel");
    expect(await names()).toEqual(["Bufanda"]);
  });
  it("el botón de volver guarda antes de ir al menú", async () => {
    await saveProject("a", stored());
    const { router } = await openApp();
    fireEvent.change(await nameInMore(), { target: { value: "Manta azul" } });
    db.fail.commit = true;
    await closeMore();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Volver al menú" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(router.state.location.pathname).toBe("/imagen");
    db.fail.commit = false;
    fireEvent.click(screen.getByRole("button", { name: "Volver al menú" }));
    await screen.findByRole("button", { name: /Mis guardados/ });
    expect(await names()).toEqual(["Manta azul"]);
  });
  it("cada cambio de paso se recuerda en lo guardado", async () => {
    await saveProject("a", stored());
    await openApp("/imagen?paso=colores");
    await waitFor(async () => expect((await listProjects())[0]?.step).toBe("colores"));
  });
  it.each([
    ["damaged", "{"],
    ["unknown", '{"kind":"otra cosa"}'],
  ])("rejects a %s file without offering anything", async (_, text) => {
    await saveProject("a", stored());
    const { container } = await openApp();
    const error = vi.spyOn(toast, "error");
    choose(container, text);
    await waitFor(() => expect(error).toHaveBeenCalledWith("El archivo no es un proyecto válido."));
    expect(await names()).toEqual(["Mi manta"]);
    expect(await listFabrics()).toEqual([]);
  });
});
