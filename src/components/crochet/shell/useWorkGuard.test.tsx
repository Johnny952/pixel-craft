import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWorkGuard } from "./useWorkGuard";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const question = "No se pudo guardar «Gorro». Si sigues, perderás sus últimos cambios. ¿Continuar?";

async function open(saves: boolean, next: () => Promise<void>) {
  const flush = vi.fn(async () => saves);
  function Page() {
    const { leave } = useWorkGuard({ name: "Gorro", flush });
    return <button onClick={() => void leave(next, "No se pudo abrir.")}>Salir</button>;
  }
  const root = createRootRoute();
  const home = createRoute({ getParentRoute: () => root, path: "/", component: () => <p>Menú</p> });
  const page = createRoute({ getParentRoute: () => root, path: "/tejidos", component: Page });
  const router = createRouter({
    routeTree: root.addChildren([home, page]),
    history: createMemoryHistory({ initialEntries: ["/tejidos"] }),
  });
  render(<RouterProvider router={router as never} />);
  await screen.findByRole("button", { name: "Salir" });
  return { router, flush };
}

const leave = () => act(async () => void fireEvent.click(screen.getByRole("button")));

describe("useWorkGuard", () => {
  it("si se guardó, sigue sin preguntar", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const next = vi.fn(async () => {});
    await open(true, next);
    await leave();
    expect(next).toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("si no se pudo guardar, pregunta", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const next = vi.fn(async () => {});
    await open(false, next);
    await leave();
    expect(confirm).toHaveBeenCalledWith(question);
    expect(next).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await leave();
    expect(next).toHaveBeenCalled();
  });

  it("si next falla, avisa con failure", async () => {
    const error = vi.spyOn(toast, "error");
    await open(true, async () => {
      throw new Error("roto");
    });
    await leave();
    expect(error).toHaveBeenCalledWith("No se pudo abrir.");
  });

  it("otra ruta pregunta si no se guardó; la misma no", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { router, flush } = await open(false, async () => {});
    await act(() => router.navigate({ to: "/tejidos", search: { x: 1 } as never }));
    expect(flush).not.toHaveBeenCalled();
    act(() => void router.navigate({ to: "/" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(question));
    expect(router.state.location.pathname).toBe("/tejidos");
  });
});
