import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { Route as HomeRoute } from "@/routes/index";
import { Route as FabricsRoute } from "@/routes/tejidos";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";
import { Sheet } from "./Sheet";
import { useSheet } from "./useSheet";
import { useWorkGuard } from "./useWorkGuard";
import { WorkShell } from "./WorkShell";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const after = vi.fn();

function Harness() {
  const sheet = useSheet("mas");
  // Guardar falla: cualquier salida de la ruta preguntaría.
  useWorkGuard({ name: "Gorro", flush: async () => false });
  return (
    <WorkShell
      name="Gorro"
      status="error"
      onBack={() => {}}
      onMore={sheet.show}
      canvas={null}
      controls={null}
    >
      <Sheet title="Opciones" open={sheet.open} onClose={() => sheet.close()}>
        <button onClick={() => sheet.close(after)}>Seguir</button>
      </Sheet>
    </WorkShell>
  );
}

async function openHarness() {
  const root = createRootRoute();
  const home = createRoute({ getParentRoute: () => root, path: "/", component: () => <p>Menú</p> });
  const page = createRoute({ getParentRoute: () => root, path: "/tejidos", component: Harness });
  const router = createRouter({
    routeTree: root.addChildren([home, page]),
    history: createMemoryHistory({ initialEntries: ["/", "/tejidos?paso=vueltas"], initialIndex: 1 }),
  });
  render(<RouterProvider router={router as never} />);
  await screen.findByRole("banner");
  return router;
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const dialog = () => screen.queryByRole("dialog");

describe("useSheet", () => {
  it("atrás cierra la hoja y se queda en la ruta", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const router = await openHarness();
    click("Más");
    expect(await screen.findByRole("dialog", { name: "Opciones" })).toBeInTheDocument();
    act(() => router.history.back());
    await waitFor(() => expect(dialog()).toBeNull());
    expect(router.state.location.pathname).toBe("/tejidos");
    expect(router.state.location.search).toEqual({ paso: "vueltas" });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("close(after) corre after cuando ya volvió, sin entrada sobrante", async () => {
    const router = await openHarness();
    const length = router.history.length;
    let seen: unknown = "sin correr";
    after.mockImplementation(() => (seen = router.history.location.state));
    for (let i = 0; i < 2; i++) {
      click("Más");
      await screen.findByRole("dialog");
      click("Seguir");
      await waitFor(() => expect(dialog()).toBeNull());
    }
    expect(after).toHaveBeenCalledTimes(2);
    expect(seen).toMatchObject({ __TSR_index: 1 });
    expect(seen).not.toHaveProperty("sheet");
    expect(router.history.length).toBe(length + 1);
    expect(router.history.location.state.__TSR_index).toBe(1);
  });

  it("el botón Cerrar también vuelve atrás", async () => {
    const router = await openHarness();
    click("Más");
    await screen.findByRole("dialog");
    click("Cerrar");
    await waitFor(() => expect(dialog()).toBeNull());
    expect(router.history.location.state.__TSR_index).toBe(1);
  });
});

describe("cambiar de paso", () => {
  it("reemplaza la entrada", async () => {
    installFakeIndexedDB();
    localStorage.clear();
    stubCanvas();
    const root = createRootRoute();
    const home = HomeRoute.update({ id: "/", path: "/", getParentRoute: () => root } as never);
    const page = FabricsRoute.update({
      id: "/tejidos",
      path: "/tejidos",
      getParentRoute: () => root,
    } as never);
    const router = createRouter({
      routeTree: root.addChildren([home as never, page as never]),
      history: createMemoryHistory({ initialEntries: ["/", "/tejidos"], initialIndex: 1 }),
    });
    render(<RouterProvider router={router as never} />);
    fireEvent.click(await screen.findByRole("button", { name: "Crear tejido" }));
    fireEvent.click(await screen.findByRole("button", { name: /Tejer/ }));
    await waitFor(() => expect(router.state.location.search).toEqual({ paso: "tejer" }));
    act(() => router.history.back());
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });
});
