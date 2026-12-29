import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubCanvas } from "@/components/crochet/fabric/canvas-stubs";
import { defaultProject } from "@/lib/crochet/defaults";
import { saveProject } from "@/lib/crochet/storage";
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
  // Solo «Retoques» se desplaza; los demás pasos ocupan lo que hay.
  async function example() {
    const view = await open("/imagen?paso=retoques");
    await screen.findByText("Mis proyectos");
    click(/Probar con el ejemplo/);
    await screen.findByRole("button", { name: "Más" });
    step(/Retoques/);
    await screen.findByText("Mis proyectos");
    return view;
  }

  it("vuelve arriba al cambiar de paso", async () => {
    const { container } = await example();
    scrollDown(container);
    step(/Colores/);
    await screen.findByRole("tab", { name: "Paleta" });
    step(/Retoques/);
    await waitFor(() => expect(box(container).scrollTop).toBe(0));
  });

  it("vuelve arriba al abrir otro proyecto sin cambiar de paso", async () => {
    await saveProject("a", { ...defaultProject(), name: "Mi manta", layers: [] });
    await saveProject("b", { ...defaultProject(), name: "Gorro", layers: [] });
    const { container } = await open("/imagen?paso=retoques");
    await screen.findByText("Mis proyectos");
    scrollDown(container);
    click("Mis proyectos");
    fireEvent.click(await screen.findByRole("button", { name: /^Abrir / }));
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
  // Abrir otro tejido o empezar uno pasa por el menú, que desmonta la pantalla entera.
  const panel = (container: HTMLElement) => container.querySelector(".rounds-scrollable")!;
  async function existing() {
    await storage.saveFabric("a", { ...sampleDoily(), name: "Mantel" }, true);
    const view = await open("/tejidos?paso=vueltas");
    await screen.findByRole("heading", { name: /^Vuelta \d+ de \d+$/ });
    panel(view.container).scrollTop = 200;
    expect(panel(view.container).scrollTop).toBe(200);
    return view;
  }

  it("vuelve arriba al cambiar de etapa", async () => {
    const { container } = await existing();
    step(/Color y medida/);
    await screen.findByLabelText("Color");
    step(/Vueltas/);
    await screen.findByRole("heading", { name: /^Vuelta \d+ de \d+$/ });
    expect(panel(container).scrollTop).toBe(0);
  });

  it("no se mueve al editar el mismo tejido", async () => {
    const { container } = await existing();
    click("Agregar");
    expect(panel(container).scrollTop).toBe(200);
  });
});
