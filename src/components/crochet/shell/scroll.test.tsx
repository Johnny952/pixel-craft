import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import * as storage from "@/lib/crochet/fabric/storage";
import { Route as ImageRoute } from "@/routes/imagen";
import { Route as FabricsRoute } from "@/routes/tejidos";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";

vi.mock("@/components/crochet/Composer", () => ({ Composer: () => <p>Lienzo</p> }));

beforeEach(() => {
  installFakeIndexedDB();
  localStorage.clear();
  stubCanvas();
  vi.stubGlobal(
    "Worker",
    class {
      postMessage() {}
      terminate() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(url: string) {
  const root = createRootRoute();
  const image = ImageRoute.update({
    id: "/imagen",
    path: "/imagen",
    getParentRoute: () => root,
  } as never);
  const fabrics = FabricsRoute.update({
    id: "/tejidos",
    path: "/tejidos",
    getParentRoute: () => root,
  } as never);
  const router = createRouter({
    routeTree: root.addChildren([image as never, fabrics as never]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  const view = render(<RouterProvider router={router as never} />);
  await screen.findByRole("banner");
  return view;
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const step = (name: RegExp) =>
  fireEvent.click(
    screen.getAllByRole("button", { name }).find((b) => b.closest("nav.work-steps"))!,
  );
const box = (container: HTMLElement) => container.querySelector(".work-canvas > div")!;
function scrollDown(container: HTMLElement) {
  box(container).scrollTop = 200;
  expect(box(container).scrollTop).toBe(200);
}

describe("desplazamiento al cambiar de paso o de trabajo en /imagen", () => {
  async function example() {
    const view = await open("/imagen");
    await screen.findByText("Mis proyectos");
    click(/Probar con el ejemplo/);
    await screen.findByLabelText("Nombre del proyecto");
    return view;
  }

  it("vuelve arriba al cambiar de paso", async () => {
    const { container } = await example();
    scrollDown(container);
    step(/Compilar/);
    await waitFor(() => expect(box(container).scrollTop).toBe(0));
  });

  it("vuelve arriba al crear otro proyecto sin cambiar de paso", async () => {
    const { container } = await open("/imagen");
    await screen.findByText("Mis proyectos");
    scrollDown(container);
    click(/Probar con el ejemplo/);
    await screen.findByLabelText("Nombre del proyecto");
    await waitFor(() => expect(box(container).scrollTop).toBe(0));
  });

  it("no se mueve al editar el mismo proyecto", async () => {
    const { container } = await example();
    scrollDown(container);
    fireEvent.change(screen.getByLabelText("Nombre del proyecto"), { target: { value: "Otro" } });
    await waitFor(() => expect(screen.getByLabelText("Nombre del proyecto")).toHaveValue("Otro"));
    expect(box(container).scrollTop).toBe(200);
  });
});

describe("desplazamiento al cambiar de paso o de trabajo en /tejidos", () => {
  const nameField = () => screen.findByRole("textbox", { name: "Nombre del tejido" });
  async function existing() {
    await storage.saveFabric("a", { ...sampleDoily(), name: "Mantel" }, true);
    const view = await open("/tejidos?paso=medida");
    await nameField();
    return view;
  }

  it("vuelve arriba al cambiar de etapa", async () => {
    const { container } = await existing();
    scrollDown(container);
    step(/Tejer/);
    await waitFor(() => expect(box(container).scrollTop).toBe(0));
  });

  it("vuelve arriba al empezar uno nuevo", async () => {
    const { container } = await existing();
    scrollDown(container);
    await act(async () => click("Nuevo"));
    await screen.findByRole("heading", { name: "Empieza un tejido" });
    expect(box(container).scrollTop).toBe(0);
  });

  it("vuelve arriba al abrir otro tejido", async () => {
    await storage.saveFabric("b", { ...sampleDoily(), name: "Posavasos" }, true);
    const { container } = await existing();
    const other =
      ((await nameField()) as HTMLInputElement).value === "Mantel" ? "Posavasos" : "Mantel";
    scrollDown(container);
    click("Mis tejidos");
    fireEvent.click(await screen.findByRole("button", { name: `Abrir ${other}` }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Abrir un tejido lleva a sus vueltas: la barra dice cuál es.
    await waitFor(() => expect(within(screen.getByRole("banner")).getByText(other)).toBeVisible());
    expect(box(container).scrollTop).toBe(0);
  });

  it("no se mueve al editar el mismo tejido", async () => {
    const { container } = await existing();
    scrollDown(container);
    fireEvent.change(await nameField(), { target: { value: "Otro" } });
    await waitFor(async () => expect(await nameField()).toHaveValue("Otro"));
    expect(box(container).scrollTop).toBe(200);
  });
});
