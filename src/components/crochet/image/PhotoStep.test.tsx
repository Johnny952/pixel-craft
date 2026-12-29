import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi, afterAll, beforeAll } from "vitest";
import knitSeed from "../../../../scripts/phone-seeds/knit-image.json";
import { defaultProject } from "@/lib/crochet/defaults";
import { MAX_LAYERS } from "@/lib/crochet/project-schema";
import { layerSize } from "@/lib/crochet/render";
import { worldSize } from "@/lib/crochet/stitches";
import { loadProject, saveProject } from "@/lib/crochet/storage";
import type { Layer, Project } from "@/lib/crochet/types";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";
import { renderApp } from "@/test/app";
import { stubCanvas } from "../fabric/canvas-stubs";
import { PhotoStep } from "./PhotoStep";

// These steps show tabs on the phone only; the tests drive them there.
const desk = window.matchMedia;
beforeAll(() => {
  window.matchMedia = (query: string) => ({ ...desk(query), matches: true });
});
afterAll(() => {
  window.matchMedia = desk;
});

// jsdom no decodifica imágenes: un archivo con "broken" hace de foto dañada.
vi.mock("@/lib/crochet/render", async (original) => ({
  ...(await original<typeof import("@/lib/crochet/render")>()),
  loadImage: async (src: string) => {
    if (atob(src.split(",")[1] ?? "") === "broken") throw new Error("decode");
    return { naturalWidth: 100, naturalHeight: 100 };
  },
}));

beforeEach(() => {
  installFakeIndexedDB();
  localStorage.clear();
  stubCanvas();
  vi.spyOn(toast, "error").mockReturnValue(1);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const empty = (): Project => ({ ...defaultProject(), palette: [], pattern: null, layers: [] });
const world = worldSize(empty().settings);
const layer = (id: string, patch: Partial<Layer> = {}): Layer => ({
  id,
  name: `${id}.png`,
  src: "data:image/png;base64,AA==",
  naturalW: 100,
  naturalH: 100,
  x: world.width / 2,
  y: world.height / 2,
  scale: 2,
  rotation: 0,
  flipX: false,
  flipY: false,
  opacity: 1,
  crop: { x: 0, y: 0, w: 1, h: 1 },
  visible: true,
  ...patch,
});

let current: Project;
function Harness({ initial }: { initial: Layer[] }) {
  const [project, setProject] = useState<Project>(() => ({ ...empty(), layers: initial }));
  current = project;
  return <PhotoStep project={project} update={(fn) => setProject(fn)} />;
}
const open = (layers: Layer[] = [layer("a")]) => render(<Harness initial={layers} />);
const first = () => current.layers[0]!;
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => fireEvent.click(button(name));
const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const slider = (name: string) => screen.getByRole("slider", { name });
const nudge = (name: string, key = "ArrowRight") => fireEvent.keyDown(slider(name), { key });
const file = (name: string, content = "ok") => new File([content], name, { type: "image/png" });
const inputs = () => [...document.querySelectorAll<HTMLInputElement>('input[type="file"]')];
const inside = (l: Layer) => {
  const { w, h } = layerSize(l);
  return (
    l.x + w / 2 > 0 && l.x - w / 2 < world.width && l.y + h / 2 > 0 && l.y - h / 2 < world.height
  );
};
function drag(target: Element, dx: number, dy: number) {
  fireEvent.pointerDown(target, { pointerId: 1, clientX: 200, clientY: 200 });
  fireEvent.pointerMove(target, { pointerId: 1, clientX: 200 + dx, clientY: 200 + dy });
  fireEvent.pointerUp(target, { pointerId: 1, clientX: 200 + dx, clientY: 200 + dy });
}

describe("PhotoStep", () => {
  it("Elegir foto y Usar la cámara", async () => {
    open([]);
    const [pick, camera] = inputs();
    expect(pick!.accept).toBe("image/*");
    expect(pick!.hasAttribute("capture")).toBe(false);
    expect(camera!.accept).toBe("image/*");
    expect(camera!.getAttribute("capture")).toBe("environment");
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    press("Elegir foto");
    press("Usar la cámara");
    expect(click.mock.contexts).toEqual([pick, camera]);
    fireEvent.change(camera!, { target: { files: [file("gato.png")] } });
    await waitFor(() => expect(current.layers.map((l) => l.name)).toEqual(["gato.png"]));
    expect(screen.getByRole("tablist")).toBeInTheDocument();
  });

  it("una foto que no se puede abrir avisa y deja las demás como estaban", async () => {
    open();
    // Encajada entera: una foto mayor que la rejilla se recoloca para no dejar huecos.
    press("Restablecer encuadre");
    const before = first();
    tab("Capas");
    fireEvent.change(inputs()[0]!, { target: { files: [file("rota.png", "broken")] } });
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("rota.png")),
    );
    expect(current.layers).toEqual([before]);
  });

  it("Encuadre: girar, voltear, rellenar y recortar por los bordes", () => {
    open();
    press("Rotar 90°");
    expect(first().rotation).toBe(90);
    press("Rotar -90°");
    expect(first().rotation).toBe(0);
    press("Voltear horizontal");
    press("Voltear vertical");
    expect(first()).toMatchObject({ flipX: true, flipY: true });
    press("Voltear horizontal");
    press("Voltear vertical");
    press("Rellenar cuadrícula");
    expect(first().scale).toBeCloseTo(Math.max(world.width / 100, world.height / 100));

    // Encajada entera: una foto mayor que la rejilla se recoloca para no dejar huecos.
    press("Restablecer encuadre");
    const before = first();
    drag(button("Borde izquierdo del recorte"), 30, 0);
    const cut = first();
    expect(cut.crop.x).toBeGreaterThan(0);
    expect(cut.crop.x + cut.crop.w).toBeCloseTo(1);
    // El borde derecho no se mueve: lo recortado desaparece por la izquierda.
    expect(cut.x + layerSize(cut).w / 2).toBeCloseTo(before.x + layerSize(before).w / 2);
    drag(button("Borde inferior del recorte"), 0, -30);
    expect(first().crop.h).toBeLessThan(1);
    expect(first().crop.y).toBe(0);
  });

  it("la foto se mueve con un dedo y nunca se pierde fuera de la rejilla", () => {
    open();
    tab("Capas");
    const surface = screen.getByTestId("photo-surface");
    const start = first();
    drag(surface, 20, 0);
    expect(first().x).toBeGreaterThan(start.x);
    expect(first().y).toBe(start.y);
    drag(surface, 0, 0);
    fireEvent.pointerDown(surface, { pointerId: 1, clientX: 200, clientY: 200 });
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 9000, clientY: 200 });
    expect(inside(first())).toBe(true);
  });

  it("dos dedos escalan la foto", () => {
    open();
    const surface = screen.getByTestId("photo-surface");
    const finger = (kind: "pointerDown" | "pointerMove", pointerId: number, clientX: number) =>
      fireEvent[kind](surface, { pointerId, clientX, clientY: 200, isPrimary: pointerId === 1 });
    finger("pointerDown", 1, 180);
    finger("pointerDown", 2, 220);
    finger("pointerMove", 1, 160);
    finger("pointerMove", 2, 240);
    expect(first().scale).toBeCloseTo(4);
    expect(first().x).toBeCloseTo(world.width / 2);
  });

  type Finger = [number, number];
  const fire = (
    target: Element,
    kind: "pointerDown" | "pointerMove",
    pointerId: number,
    [clientX, clientY]: Finger,
  ) => fireEvent[kind](target, { pointerId, clientX, clientY, isPrimary: pointerId === 1 });
  const handleSpot = () => button("Borde superior del recorte").getAttribute("style");
  /**
   * Segundo dedo y pellizco sin repintar entre medias, como cuando los dos avisos llegan seguidos.
   */
  const pinch = (one: Finger, two: Finger) =>
    act(() => {
      const surface = screen.getByTestId("photo-surface");
      fire(surface, "pointerDown", 2, two);
      fire(surface, "pointerMove", 2, [two[0] + 40, two[1]]);
    });

  it.each([
    { what: "mover", target: "photo", from: [200, 200], to: [230, 220], scale: 2 },
    { what: "recortar", target: "handle", from: [200, 200], to: [240, 200], scale: 2 },
    { what: "desplazar la vista", target: "photo", from: [5, 5], to: [45, 35], scale: 0.2 },
  ] as const)(
    "un segundo dedo deshace $what, y el pellizco parte de como estaba",
    ({ target, from, to, scale }) => {
      const setUp = () => {
        cleanup();
        open([layer("a", { scale })]);
      };
      const touched = () =>
        target === "handle"
          ? button("Borde izquierdo del recorte")
          : screen.getByTestId("photo-surface");
      const other: Finger = [300, 260];

      // El mismo pellizco sin arrastre previo: la vara de medir.
      setUp();
      fire(screen.getByTestId("photo-surface"), "pointerDown", 1, [...to]);
      pinch([...to], other);
      const clean = { layer: first(), spot: handleSpot() };

      setUp();
      const before = { layer: first(), spot: handleSpot() };
      fire(touched(), "pointerDown", 1, [...from]);
      fire(touched(), "pointerMove", 1, [...to]);
      expect({ layer: first(), spot: handleSpot() }).not.toEqual(before);
      fire(screen.getByTestId("photo-surface"), "pointerDown", 2, other);
      expect({ layer: first(), spot: handleSpot() }).toEqual(before);

      setUp();
      fire(touched(), "pointerDown", 1, [...from]);
      fire(touched(), "pointerMove", 1, [...to]);
      pinch([...to], other);
      expect({ layer: first(), spot: handleSpot() }).toEqual(clean);
    },
  );

  it("Capas: elegir, ordenar, ocultar, opacidad y borrar", () => {
    open([layer("a"), layer("b")]);
    tab("Capas");
    const names = () => current.layers.map((l) => l.id);
    press("a.png");
    expect(button("a.png")).toHaveAttribute("aria-pressed", "true");
    press("Subir capa");
    expect(names()).toEqual(["b", "a"]);
    press("Bajar capa");
    expect(names()).toEqual(["a", "b"]);
    press("Ocultar a.png");
    expect(first().visible).toBe(false);
    press("Mostrar a.png");
    expect(first().visible).toBe(true);
    press("a.png");
    nudge("Opacidad", "ArrowLeft");
    expect(first().opacity).toBeCloseTo(0.99);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    press("Eliminar capa");
    expect(names()).toEqual(["b"]);
  });

  it("Ajuste fino conserva todos los deslizadores de hoy, incluidos los cuatro del recorte", () => {
    open([layer("a", { crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } })]);
    tab("Ajuste fino");
    const all = ["Rotación", "Escala", "Opacidad", "Izquierda", "Arriba", "Ancho", "Alto"];
    expect(screen.getAllByRole("slider").map((s) => s.getAttribute("aria-label"))).toEqual(all);
    nudge("Rotación");
    nudge("Escala");
    nudge("Opacidad", "ArrowLeft");
    nudge("Izquierda");
    nudge("Arriba");
    nudge("Ancho");
    nudge("Alto");
    expect(first()).toMatchObject({ rotation: 1, opacity: 0.99 });
    expect(first().scale).toBeGreaterThan(2);
    expect(first().crop.x).toBeCloseTo(0.11);
    expect(first().crop.y).toBeCloseTo(0.11);
    expect(first().crop.w).toBeCloseTo(0.51);
    expect(first().crop.h).toBeCloseTo(0.51);
  });

  it("cada control ofrece Restablecer", () => {
    const changed = {
      rotation: 45,
      scale: 3,
      opacity: 0.4,
      crop: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 },
    };
    open([layer("a", { ...changed, flipX: true, flipY: true, x: 10, y: 10 })]);
    press("Restablecer encuadre");
    const fit = Math.min(world.width / 100, world.height / 100);
    expect(first()).toMatchObject({
      rotation: 0,
      flipX: false,
      flipY: false,
      scale: fit,
      x: world.width / 2,
      y: world.height / 2,
      crop: { x: 0, y: 0, w: 1, h: 1 },
      opacity: 0.4,
    });
    cleanup();
    open([layer("a", changed)]);
    tab("Ajuste fino");
    for (const name of ["rotación", "escala", "opacidad", "izquierda", "arriba", "ancho", "alto"])
      press(`Restablecer ${name}`);
    expect(first()).toMatchObject({ rotation: 0, scale: fit, opacity: 1 });
    expect(first().crop).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    tab("Capas");
    expect(button("Restablecer opacidad")).toBeInTheDocument();
  });
});

describe("los pasos desde Foto", () => {
  const later = ["Tamaño y puntada", "Colores", "Retoques", "Tejer"];
  const step = (name: string) =>
    within(screen.getByRole("navigation", { name: "Fases del proyecto" })).getByRole("button", {
      name: new RegExp(`${name}$`),
    });
  async function openStored(project: Project) {
    await saveProject("a", project);
    expect((await loadProject()).project?.name).toBe(project.name);
    renderApp("/imagen");
    await screen.findByRole("navigation", { name: "Fases del proyecto" });
    await act(async () => {});
  }

  it("sin foto visible ni patrón, los demás pasos se apagan: «Primero elige una foto.»", async () => {
    await openStored({ ...empty(), layers: [layer("a", { visible: false })] });
    for (const name of later) expect(step(name)).toHaveAttribute("aria-disabled", "true");
    expect(step("Foto")).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(step("Colores"));
    expect(screen.getByRole("status")).toHaveTextContent("Primero elige una foto.");
  });

  it("con patrón y sin foto, Colores, Retoques y Tejer siguen abiertos", async () => {
    await openStored({ ...(structuredClone(knitSeed) as unknown as Project), layers: [] });
    for (const name of later) expect(step(name)).not.toHaveAttribute("aria-disabled", "true");
  });

  it("⋯ ofrece lo que estaba en la barra del proyecto", async () => {
    await openStored({ ...empty(), name: "Mi manta" });
    press("Más");
    const sheet = within(await screen.findByRole("dialog"));
    expect(sheet.getByLabelText("Nombre del proyecto")).toHaveValue("Mi manta");
    for (const name of [
      "Nuevo",
      "Importar",
      "Exportar proyecto",
      "Ayuda",
      "Tejidos",
    ])
      expect(sheet.getByRole("button", { name })).toBeInTheDocument();
    expect(sheet.getByRole("button", { name: /PDF/ })).toBeInTheDocument();
    expect(sheet.getByRole("button", { name: /PNG/ })).toBeInTheDocument();
    expect(sheet.getByRole("button", { name: /Modo (claro|oscuro)/ })).toBeInTheDocument();
  });
});

describe("PhotoStep keeps images on the grid", () => {
  const whole = () => {
    const { w, h } = layerSize(first());
    expect(first().x).toBeGreaterThanOrEqual(w / 2 - 1e-6);
    expect(first().x).toBeLessThanOrEqual(world.width - w / 2 + 1e-6);
    expect(first().y).toBeGreaterThanOrEqual(h / 2 - 1e-6);
    expect(first().y).toBeLessThanOrEqual(world.height - h / 2 + 1e-6);
  };
  const small = () =>
    layer("a", { naturalW: 10, naturalH: 10, scale: 1, x: world.width / 2, y: world.height / 2 });

  it("stops a dragged image at the edge", () => {
    open([small()]);
    const surface = screen.getByTestId("photo-surface");
    drag(surface, 5000, 5000);
    expect(first().x).toBeGreaterThan(world.width / 2);
    whole();
  });

  it("stops it at the opposite edge too", () => {
    open([small()]);
    drag(screen.getByTestId("photo-surface"), -5000, -5000);
    expect(first().x).toBeLessThan(world.width / 2);
    whole();
  });

  it("brings an image back when turning it would leave it outside", () => {
    open([layer("a", { naturalW: 40, naturalH: 10, scale: 1, x: 20, y: 5 })]);
    press("Rotar 90°");
    expect(Math.abs(first().rotation)).toBe(90);
    expect(first().y).toBeCloseTo(20);
  });

  /** Saved outside the grid by an earlier version. */
  const outside = () => layer("a", { naturalW: 10, naturalH: 10, scale: 1, x: -40, y: -30 });
  const place = () => {
    const { x, y, scale } = first();
    return { x, y, scale };
  };

  it.each([
    ["cambiar la opacidad", () => (tab("Capas"), nudge("Opacidad", "ArrowLeft"))],
    ["voltear en horizontal", () => press("Voltear horizontal")],
    ["voltear en vertical", () => press("Voltear vertical")],
  ])("%s no mueve una capa que estaba fuera", (_, act) => {
    open([outside()]);
    const before = first();
    act();
    expect(first()).not.toEqual(before);
    expect(place()).toEqual({ x: -40, y: -30, scale: 1 });
  });

  const cropped = () => ({ ...outside(), crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } });
  it.each(
    ["Izquierda", "Arriba", "Ancho", "Alto"].flatMap((name) => [
      [`mover «${name}»`, () => nudge(name)],
      [`restablecer «${name}»`, () => press(`Restablecer ${name.toLowerCase()}`)],
    ]) as [string, () => void][],
  )("recorte: %s acomoda la capa", (_, act) => {
    open([cropped()]);
    tab("Ajuste fino");
    act();
    expect(first().crop).not.toEqual(cropped().crop);
    whole();
  });

  it("recortar con el dedo también la acomoda", () => {
    open([outside()]);
    drag(button("Borde izquierdo del recorte"), 30, 0);
    expect(first().crop.x).toBeGreaterThan(0);
    whole();
  });

  it("cancelar el recorte la devuelve exactamente como estaba", () => {
    open([outside()]);
    const before = first();
    const edge = button("Borde izquierdo del recorte");
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 200, clientY: 200, isPrimary: true });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 230, clientY: 200, isPrimary: true });
    expect(first().crop).not.toEqual(before.crop);
    const surface = screen.getByTestId("photo-surface");
    fireEvent.pointerDown(surface, { pointerId: 2, clientX: 300, clientY: 260, isPrimary: false });
    expect(first()).toEqual(before);
  });

  it("moverla sí la acomoda", () => {
    // Asoma por el centro de la vista, que es donde cae el dedo.
    const x = world.width * 0.9;
    open([layer("a", { naturalW: world.width, naturalH: world.height, scale: 1, x })]);
    drag(screen.getByTestId("photo-surface"), -20, 0);
    expect(first().x).toBeCloseTo(world.width / 2);
  });

  it.each([
    ["escalarla", () => (tab("Ajuste fino"), nudge("Escala"))],
    ["girarla", () => press("Rotar 90°")],
  ])("%s sí la acomoda", (_, act) => {
    open([outside()]);
    act();
    whole();
  });

  it("«Eliminar capa» pregunta antes y cancelar la deja", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    open();
    tab("Capas");
    press("Eliminar capa");
    expect(confirm).toHaveBeenCalledWith("¿Eliminar esta capa? No se puede deshacer.");
    expect(current.layers.map((l) => l.id)).toEqual(["a"]);
    confirm.mockReturnValue(true);
    press("Eliminar capa");
    expect(current.layers).toEqual([]);
  });
});

describe("PhotoStep image upload", () => {
  const upload = (files: File[]) => fireEvent.change(inputs()[0]!, { target: { files } });
  const names = () => current.layers.map((l) => l.name);

  it("skips a format that could not be saved and says which file it was", async () => {
    open([]);
    upload([new File(["ok"], "foto.gif", { type: "image/gif" }), file("buena.png")]);
    await waitFor(() => expect(names()).toEqual(["buena.png"]));
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("foto.gif"));
  });
  it("continues with the other images when one is damaged", async () => {
    open([]);
    upload([file("rota.png", "broken"), file("buena.png")]);
    await waitFor(() => expect(names()).toEqual(["buena.png"]));
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("rota.png"));
  });
  it("stops at the layer limit even within one selection of files", async () => {
    open(Array.from({ length: MAX_LAYERS - 1 }, (_, i) => layer(`l${i}`)));
    upload([file("a.png"), file("b.png")]);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("b.png")),
    );
    expect(current.layers).toHaveLength(MAX_LAYERS);
  });
});
