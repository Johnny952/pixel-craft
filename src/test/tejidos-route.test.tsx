import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { defaultProject } from "@/lib/crochet/defaults";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import * as storage from "@/lib/crochet/fabric/storage";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { Route } from "@/routes/tejidos";
import { installFakeIndexedDB } from "./fake-indexeddb";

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
  document.documentElement.classList.remove("dark");
});

async function open(url = "/tejidos") {
  const root = createRootRoute();
  const page = Route.update({
    id: "/tejidos",
    path: "/tejidos",
    getParentRoute: () => root,
  } as never);
  const router = createRouter({
    routeTree: root.addChildren([page as never]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  const view = render(<RouterProvider router={router as never} />);
  await screen.findByRole("banner");
  await waitFor(() => expect(screen.queryByText("Abriendo tu taller…")).toBeNull());
  return { ...view, router };
}

const named = (name: string): Fabric => ({ ...sampleDoily(), name });
const nameField = () => screen.findByRole("textbox", { name: "Nombre del tejido" });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const start = () => screen.findByRole("heading", { name: "Empieza un tejido" });

function choose(container: HTMLElement, text: string) {
  const file = Object.assign(new File([text], "x.json"), { text: async () => text });
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
}

describe("/tejidos", () => {
  it("opens on the start screen without data, and creates a fabric there", async () => {
    await open();
    expect(await start()).toBeInTheDocument();
    click("Crear tejido");
    expect(await nameField()).toHaveValue("Mi nuevo tejido");
    expect(await storage.listFabrics()).toHaveLength(1);
  });

  it("opens on the saved design", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open();
    expect(await nameField()).toHaveValue("Mantel");
    expect(screen.getByRole("list", { name: "Vueltas" }).children).toHaveLength(11);
  });

  it("opens the design stage when the address asks for one that does not exist", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open("/tejidos?etapa=9");
    await nameField();
    expect(screen.getByRole("button", { name: /Diseñar/ })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("list", { name: "Vueltas" })).toBeInTheDocument();
  });

  it("goes from one stage to the other through the address", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    const { router } = await open("/tejidos?etapa=1");
    await nameField();
    expect(screen.getByRole("button", { name: /Tejer/ })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("button", { name: /^Siguiente/ })).toBeInTheDocument();
    click(/Diseñar/);
    expect(await screen.findByRole("list", { name: "Vueltas" })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ etapa: 0 });
  });
});

describe("files", () => {
  it("imports what it exported, as another fabric", async () => {
    let exported = "";
    vi.spyOn(storage, "exportFabric").mockImplementation((f) => {
      exported = JSON.stringify(f);
    });
    await storage.saveFabric("a", named("Mantel"), true);
    const { container } = await open();
    await nameField();
    click("Exportar");
    fireEvent.change(await nameField(), { target: { value: "Otro" } });
    choose(container, exported);
    await waitFor(async () => expect(await nameField()).toHaveValue("Mantel"));
    const names = (await storage.listFabrics()).map((f) => f.name);
    expect(names.sort()).toEqual(["Mantel", "Otro"]);
  });

  it.each([
    ["a damaged file", "{ roto"],
    ["a damaged fabric", JSON.stringify({ ...sampleDoily(), rounds: [] })],
    ["a grid project", JSON.stringify(defaultProject())],
  ])("refuses %s and keeps the design", async (_, text) => {
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    await storage.saveFabric("a", named("Mantel"), true);
    const { container } = await open();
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
    await open();
    fireEvent.change(await nameField(), { target: { value: "Mantel rojo" } });
    click("Mis tejidos");
    fireEvent.click(await screen.findByRole("button", { name: "Abrir Carpeta" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await nameField()).toHaveValue("Carpeta");
    expect((await storage.listFabrics()).map((f) => f.name)).toContain("Mantel rojo");
  });

  it("asks when the current one cannot be saved, and stays if the answer is no", async () => {
    await storage.saveFabric("a", named("Mantel"), true);
    await open();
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
    await open();
    await nameField();
    click("Nuevo");
    await start();
    click("Volver al diseño");
    expect(await nameField()).toHaveValue("Mantel");
  });

  it("deletes another fabric from the list after asking", async () => {
    await storage.saveFabric("b", named("Carpeta"));
    await storage.saveFabric("a", named("Mantel"), true);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await open();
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
