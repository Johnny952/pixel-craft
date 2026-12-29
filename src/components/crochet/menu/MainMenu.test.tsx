import { announceOffline } from "@/lib/offline/ready";
import { cleanup, fireEvent, screen, waitFor, within, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { defaultProject, emptyProject, NEW_PROJECT_NAME } from "@/lib/crochet/defaults";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { listFabrics, loadFabric, saveFabric } from "@/lib/crochet/fabric/storage";
import { listProjects, loadProject, saveProject } from "@/lib/crochet/storage";
import { jsonFile, renderApp } from "@/test/app";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";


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

async function openMenu() {
  const view = renderApp("/");
  await screen.findByRole("button", { name: /Mis guardados/ });
  return view;
}
const stored = (name = "Mi manta") => ({ ...defaultProject(), name, layers: [] });
const names = async () => (await listProjects()).map((p) => p.name).sort();
const press = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));
/** La barra del taller dice qué proyecto está abierto. */
async function openedProject(name: string) {
  await screen.findByRole("button", { name: "Más" });
  await within(screen.getByRole("banner")).findByText(name);
}
const at = (router: { state: { location: { pathname: string } } }, pathname: string) =>
  waitFor(() => expect(router.state.location.pathname).toBe(pathname));
async function openSaved() {
  press(/Mis guardados/);
  return within(await screen.findByRole("dialog"));
}

describe("menu", () => {
  it("sin nada guardado ofrece el ejemplo de los tulipanes", async () => {
    const { router } = await openMenu();
    expect(screen.queryByRole("button", { name: /Seguir tejiendo/ })).toBeNull();
    press(/Probar con el ejemplo/);
    await at(router, "/imagen");
    await waitFor(async () => expect(await names()).toEqual([defaultProject().name]));
  });

  it("Seguir tejiendo muestra nombre y porcentaje y abre lo último", async () => {
    await saveProject("a", stored("Gorro"), true);
    await new Promise((done) => setTimeout(done, 5));
    await saveFabric("f", { ...sampleDoily(), name: "Tapete" }, true);
    const { router } = await openMenu();
    const card = screen.getByRole("button", { name: /Seguir tejiendo/ });
    expect(card.textContent).toContain("Tapete, 0 %");
    expect(screen.queryByRole("button", { name: /Probar con el ejemplo/ })).toBeNull();
    fireEvent.click(card);
    await at(router, "/tejidos");
    expect(router.state.location.search).toEqual({ paso: "vueltas" });
  });

  it("muestra las cuatro entradas con su texto", async () => {
    await saveProject("a", stored(), true);
    await openMenu();
    expect(screen.getByRole("button", { name: /Seguir tejiendo/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Desde una imagen/ }).textContent).toContain(
      "Convierte una foto en patrón.",
    );
    expect(screen.getByRole("button", { name: /Punto por punto/ }).textContent).toContain(
      "Arma tu tejido vuelta a vuelta.",
    );
    expect(screen.getByRole("button", { name: /Mis guardados/ }).textContent).toContain(
      "Abrir o importar un tejido.",
    );
  });

  it("Desde una imagen no borra lo guardado", async () => {
    await saveProject("a", stored(), true);
    const { router } = await openMenu();
    press(/Desde una imagen/);
    await at(router, "/imagen");
    expect(router.state.location.search).toEqual({ paso: "foto" });
    expect(await names()).toEqual(["Mi manta", NEW_PROJECT_NAME].sort());
    expect((await loadProject()).project?.name).toBe(NEW_PROJECT_NAME);
    expect(localStorage.getItem("punto-palette-default-v2")).toBe("done");
  });

  it("reutiliza el proyecto activo si está vacío e intacto", async () => {
    await saveProject("a", emptyProject(), true);
    const { router } = await openMenu();
    press(/Desde una imagen/);
    await at(router, "/imagen");
    expect(await names()).toEqual([NEW_PROJECT_NAME]);
  });

  const tapAndReturn = async (router: Parameters<typeof at>[0]) => {
    press(/Desde una imagen/);
    await at(router, "/imagen");
    await openedProject(NEW_PROJECT_NAME);
    press("Volver al menú");
    await screen.findByRole("button", { name: /Mis guardados/ });
  };

  it("ir a Desde una imagen y volver deja en la tarjeta el trabajo anterior", async () => {
    await saveProject("a", stored("Gorro"), true);
    const { router } = await openMenu();
    await tapAndReturn(router);
    expect(screen.getByRole("button", { name: /Seguir tejiendo/ }).textContent).toContain("Gorro");
    const sheet = await openSaved();
    expect(sheet.getByRole("button", { name: `Abrir ${NEW_PROJECT_NAME}` })).toBeTruthy();
  });

  it("sin nada guardado, ir y volver mantiene el ejemplo", async () => {
    const { router } = await openMenu();
    await tapAndReturn(router);
    expect(screen.getByRole("button", { name: /Probar con el ejemplo/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Seguir tejiendo/ })).toBeNull();
  });

  it("reutiliza el proyecto vacío aunque entretanto se abra otro", async () => {
    await saveProject("a", stored("Gorro"), true);
    const { router } = await openMenu();
    await tapAndReturn(router);
    press(/Seguir tejiendo/);
    await at(router, "/imagen");
    await openedProject("Gorro");
    press("Volver al menú");
    await screen.findByRole("button", { name: /Mis guardados/ });
    await tapAndReturn(router);
    expect(await names()).toEqual(["Gorro", NEW_PROJECT_NAME].sort());
  });

  it("un proyecto con solo el nombre cambiado es un trabajo y no se reutiliza", async () => {
    await saveProject("a", { ...emptyProject(), name: "Bufanda" }, true);
    const { router } = await openMenu();
    expect(screen.getByRole("button", { name: /Seguir tejiendo/ }).textContent).toContain("Bufanda");
    await tapAndReturn(router);
    expect(await names()).toEqual(["Bufanda", NEW_PROJECT_NAME].sort());
    expect(screen.getByRole("button", { name: /Seguir tejiendo/ }).textContent).toContain("Bufanda");
  });

  it("Punto por punto no crea nada hasta tocar Crear", async () => {
    await saveFabric("f", sampleDoily(), true);
    const before = await listFabrics();
    const { router } = await openMenu();
    press(/Punto por punto/);
    await screen.findByRole("button", { name: "Crear tejido" });
    expect(router.state.location.search).toEqual({ paso: "inicio", nuevo: true });
    press("Volver al menú");
    await screen.findByRole("button", { name: /Mis guardados/ });
    expect(await listFabrics()).toEqual(before);
    press(/Punto por punto/);
    fireEvent.click(await screen.findByRole("button", { name: "Crear tejido" }));
    await waitFor(async () => expect(await listFabrics()).toHaveLength(2));
    await waitFor(() => expect(router.state.location.search).toEqual({ paso: "vueltas" }));
  });

  it("Borrar pregunta; al cancelar sigue ahí", async () => {
    await saveProject("a", stored(), true);
    await openMenu();
    const sheet = await openSaved();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(sheet.getByRole("button", { name: "Eliminar Mi manta" }));
    await act(async () => {});
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("«Mi manta»"));
    expect(await names()).toEqual(["Mi manta"]);
    confirm.mockReturnValue(true);
    fireEvent.click(sheet.getByRole("button", { name: "Eliminar Mi manta" }));
    await waitFor(() => expect(sheet.queryByText("Mi manta")).toBeNull());
    expect(await names()).toEqual([]);
  });

  it("guardado viejo sin dibujo muestra el genérico", async () => {
    await saveProject("a", stored(), true);
    await openMenu();
    const sheet = await openSaved();
    expect(sheet.getByRole("img", { name: "Sin dibujo" })).toBeTruthy();
  });

  it("un guardado sin marca de avance se abre en tejer si ya tiene avance", async () => {
    await saveFabric("f", { ...sampleDoily(), progress: { ...sampleDoily().progress, round: 2 } });
    const library = db.read("tejidos:library") as { items: { started?: boolean }[] };
    delete library.items[0]!.started;
    db.seed("tejidos:library", library);
    const { router } = await openMenu();
    press(/Seguir tejiendo/);
    await at(router, "/tejidos");
    expect(router.state.location.search).toEqual({ paso: "tejer" });
  });

  it("la lista junta los dos modos, abre el elegido y cierra la hoja", async () => {
    await saveFabric("f", { ...sampleDoily(), name: "Tapete" }, true);
    await new Promise((done) => setTimeout(done, 5));
    await saveProject("a", stored("Gorro"), true);
    const { router } = await openMenu();
    const sheet = await openSaved();
    const rows = sheet.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows[0]).toContain("Gorro");
    expect(rows[0]).toContain("Desde una imagen");
    expect(rows[1]).toContain("Tapete");
    expect(rows[1]).toContain("Punto por punto");
    fireEvent.click(sheet.getByRole("button", { name: "Abrir Tapete" }));
    await at(router, "/tejidos");
    expect((await loadFabric()).fabric?.name).toBe("Tapete");
    expect(router.history.location.state.sheet).toBeUndefined();
  });

  it("importar desde la lista abre el modo del archivo", async () => {
    const { router } = await openMenu();
    const sheet = await openSaved();
    const input = sheet.getByLabelText("Importar archivo");
    const error = vi.spyOn(toast, "error");
    fireEvent.change(input, { target: { files: [jsonFile("{}")] } });
    await waitFor(() => expect(error).toHaveBeenCalledWith("El archivo no es un trabajo válido."));
    expect(await listProjects()).toEqual([]);
    fireEvent.change(input, {
      target: { files: [jsonFile({ ...sampleDoily(), name: "Importado" })] },
    });
    await at(router, "/tejidos");
    expect((await loadFabric()).fabric?.name).toBe("Importado");
  });

  it("sin nada guardado, «Mis guardados» lo dice", async () => {
    await openMenu();
    const sheet = await openSaved();
    expect(sheet.getByText("Todavía no has guardado ningún tejido.")).toBeTruthy();
  });

  it("dice que ya sirve sin conexión en una línea propia, no en un aviso flotante", async () => {
    await openMenu();
    expect(screen.queryByText(/sin conexión/)).toBeNull();
    act(() => announceOffline());
    const line = screen.getByText("Lista para usar sin conexión en este dispositivo");
    expect(line.closest("main")).toBeTruthy();
  });

  it("avisa si el almacenamiento está bloqueado o ilegible", async () => {
    db.seed("current", { broken: true });
    await openMenu();
    expect(await screen.findByText("Un proyecto guardado no se pudo leer.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Descargar copia" })).toBeTruthy();
    cleanup();
    db.fail.open = true;
    const { router } = await openMenu();
    expect(await screen.findByText("Tus cambios no se están guardando.")).toBeTruthy();
    press(/Desde una imagen/);
    await at(router, "/imagen");
  });

  it("con el almacenamiento bloqueado, el ejemplo se queda en el menú y lo dice", async () => {
    db.fail.open = true;
    const { router } = await openMenu();
    const refusal = "Tu navegador no deja guardar, así que el ejemplo no se puede abrir.";
    expect(screen.queryByText(refusal)).toBeNull();
    press(/Probar con el ejemplo/);
    expect((await screen.findByText(refusal)).closest('[role="alert"]')).toBeTruthy();
    await act(async () => {});
    expect(router.state.location.pathname).toBe("/");
  });
});
