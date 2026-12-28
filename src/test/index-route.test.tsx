import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject, NEW_PROJECT_NAME } from "@/lib/crochet/defaults";
import { listProjects, loadProject, saveProject } from "@/lib/crochet/storage";
import { Route } from "@/routes/index";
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
beforeEach(() => { db = installFakeIndexedDB(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openApp(url = "/") {
  const root = createRootRoute();
  const index = Route.update({ id: "/", path: "/", getParentRoute: () => root } as never);
  const router = createRouter({ routeTree: root.addChildren([index as never]), history: createMemoryHistory({ initialEntries: [url] }) });
  const view = render(<RouterProvider router={router as never} />);
  await screen.findByText("Mis proyectos");
  await waitFor(() => expect(screen.queryByText("Abriendo tu taller…")).toBeNull());
  return view;
}
async function openExample() {
  const view = await openApp();
  fireEvent.click(screen.getByRole("button", { name: "Probar con el ejemplo" }));
  await screen.findByLabelText("Nombre del proyecto");
  return view;
}
const name = () => screen.getByLabelText<HTMLInputElement>("Nombre del proyecto");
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
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    await waitFor(() => expect(name().value).toBe("Otro"));
    expect(confirm).not.toHaveBeenCalled();
    expect(await names()).toEqual(["Mi manta", "Otro"]);
  });
  it("a new project keeps the current one, with its last changes", async () => {
    await saveProject("a", stored());
    await openApp();
    fireEvent.change(name(), { target: { value: "Manta azul" } });
    fireEvent.click(screen.getByText("Nuevo"));
    fireEvent.click(screen.getByText("Nuevo")); // a double click adds only one
    await waitFor(() => expect(name().value).toBe(NEW_PROJECT_NAME));
    expect(await names()).toEqual(["Manta azul", NEW_PROJECT_NAME].sort());
  });
  it("warns before leaving a project that could not be saved", async () => {
    await openExample();
    fireEvent.change(name(), { target: { value: "Bufanda" } });
    db.fail.commit = true;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByText("Nuevo"));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringContaining("«Bufanda»")));
    await act(async () => {});
    expect(name().value).toBe("Bufanda");
  });
  it("lists the saved projects and opens another one", async () => {
    await saveProject("a", stored());
    await saveProject("b", { ...stored(), name: "Gorro" });
    await openApp();
    fireEvent.click(screen.getByText("Mis proyectos"));
    expect(await screen.findByText("Abierto")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir Gorro" }));
    await waitFor(() => expect(name().value).toBe("Gorro"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("deletes a project only after confirming, and never the open one", async () => {
    await saveProject("a", stored());
    await saveProject("b", { ...stored(), name: "Gorro" });
    await openApp();
    fireEvent.click(screen.getByText("Mis proyectos"));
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
    fireEvent.click(screen.getByText("Mis proyectos"));
    expect(await screen.findByText(/Todavía no hay proyectos guardados/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    db.fail.open = true;
    fireEvent.click(screen.getByText("Mis proyectos"));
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
    expect(screen.getByText("Sin guardar")).toBeTruthy();
    expect(screen.getByRole("alert")).toHaveTextContent("Exporta");
  });
  it("says so when a save fails", async () => {
    await openExample();
    db.fail.commit = true;
    fireEvent.change(name(), { target: { value: "Bufanda" } });
    expect(await screen.findByText("No se pudo guardar", {}, { timeout: 2000 })).toBeTruthy();
  });
  it("limits the project name to what can be saved", async () => {
    await openExample();
    expect(name()).toHaveAttribute("maxlength", "200");
  });
});

describe("first visit", () => {
  const choice = () => screen.queryByRole("heading", { name: "¿Con qué quieres empezar?" });
  const photo = (file: string, content = "ok") => new File([content], file, { type: "image/png" });
  const pick = (files: File[]) => fireEvent.change(document.querySelector('input[type="file"][accept*="image/png"]')!, { target: { files } });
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
    expect(name().value).toBe("Mi manta");
  });
  it("asks before showing any phase", async () => {
    await openApp("/?phase=2");
    expect(choice()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Probar con el ejemplo" }));
    expect(await screen.findByText("Lienzo")).toBeTruthy();
  });
  it("keeps the chosen example for the next visit", async () => {
    await openExample();
    expect(await names()).toEqual([defaultProject().name]);
    cleanup();
    await openApp();
    expect(choice()).toBeNull();
    expect(name().value).toBe(defaultProject().name);
  });
  it("starts an own project with the chosen photos", async () => {
    await openApp("/?phase=1");
    pick([photo("gato.png"), photo("perro.png")]);
    expect(await screen.findByText("Lienzo")).toBeTruthy();
    expect(name().value).toBe(NEW_PROJECT_NAME);
    await waitFor(async () => expect(await layers()).toEqual(["gato.png", "perro.png"]), { timeout: 2000 });
  });
  it("accepts a dropped photo", async () => {
    await openApp();
    fireEvent.drop(screen.getByText(/arrástrala aquí/), { dataTransfer: { files: [photo("gato.png")] } });
    await waitFor(() => expect(name().value).toBe(NEW_PROJECT_NAME));
  });
  it("keeps asking when the photo cannot be read", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    await openApp();
    pick([photo("rota.png", "broken")]);
    await waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringContaining("rota.png")));
    expect(choice()).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: "Subir mi foto" })).toBeEnabled());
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
    await waitFor(() => expect(name().value).toBe(NEW_PROJECT_NAME));
    expect(choice()).toBeNull();
  });
});
