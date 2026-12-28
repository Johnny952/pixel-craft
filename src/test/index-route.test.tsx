import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject, NEW_PROJECT_NAME } from "@/lib/crochet/defaults";
import { listProjects, saveProject } from "@/lib/crochet/storage";
import { Route } from "@/routes/index";
import { installFakeIndexedDB } from "./fake-indexeddb";

vi.mock("@/components/crochet/Composer", () => ({ Composer: () => null }));

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(() => { db = installFakeIndexedDB(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openApp() {
  const root = createRootRoute();
  const index = Route.update({ id: "/", path: "/", getParentRoute: () => root } as never);
  const router = createRouter({ routeTree: root.addChildren([index as never]), history: createMemoryHistory({ initialEntries: ["/"] }) });
  const view = render(<RouterProvider router={router as never} />);
  await screen.findByLabelText("Nombre del proyecto");
  await waitFor(() => expect(screen.queryByText("Abriendo tu taller…")).toBeNull());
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
    await openApp();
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
    await openApp();
    expect(screen.getByText("Sin guardar")).toBeTruthy();
    expect(screen.getByRole("alert")).toHaveTextContent("Exporta");
  });
  it("says so when a save fails", async () => {
    await openApp();
    db.fail.commit = true;
    fireEvent.change(name(), { target: { value: "Bufanda" } });
    expect(await screen.findByText("No se pudo guardar", {}, { timeout: 2000 })).toBeTruthy();
  });
  it("limits the project name to what can be saved", async () => {
    await openApp();
    expect(name()).toHaveAttribute("maxlength", "200");
  });
});
