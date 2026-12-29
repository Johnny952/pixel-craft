import { useState, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { deleteRound, duplicateRound, sampleDoily, type Edit } from "@/lib/crochet/fabric/edit";
import { circle, rect } from "@/lib/crochet/fabric/fixtures";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { fabricWarnings, warningText } from "@/lib/crochet/fabric/warnings";
import { physicalRatio } from "@/lib/crochet/stitches";
import type { Corner, Project } from "@/lib/crochet/types";
import { stubCanvas } from "../fabric/canvas-stubs";
import { KnittingScreen } from "./KnittingScreen";

const canvas = vi.hoisted(() => ({ ratio: 0 }));
vi.mock("../PatternCanvas", () => ({
  PatternCanvas: ({ ratio }: { ratio: number }) => {
    canvas.ratio = ratio;
    return null;
  },
}));

let contexts: ReturnType<typeof stubCanvas>;
beforeEach(() => {
  contexts = stubCanvas();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let project: Project;
let fabric: Fabric;
let changeFabric: (fn: (f: Fabric) => Fabric) => void;
let router: { history: { location: { state: { sheet?: string } } } };
const onBack = vi.fn();
const onDesign = vi.fn();
beforeEach(() => {
  onBack.mockReset();
  onDesign.mockReset();
});

async function mount(component: () => ReactNode) {
  const root = createRootRoute();
  const page = createRoute({ getParentRoute: () => root, path: "/", component });
  const made = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await made.load();
  router = made;
  await act(async () => {
    render(<RouterProvider router={made} />);
  });
}

function ImageScreen({ initial, notice }: { initial: Project; notice?: ReactNode }) {
  const [value, set] = useState(initial);
  project = value;
  return (
    <KnittingScreen
      source={{ kind: "image", project: value, update: (fn) => set((p) => fn(p)) }}
      name="Gorro"
      status="saved"
      onBack={onBack}
      onDesign={onDesign}
      notice={notice}
    />
  );
}
function FabricScreen({ initial }: { initial: Fabric }) {
  const [value, set] = useState(initial);
  fabric = value;
  changeFabric = (fn) => set(fn);
  return (
    <KnittingScreen
      source={{ kind: "fabric", fabric: value, track: changeFabric }}
      name="Tapete"
      status="saved"
      onBack={onBack}
      onDesign={onDesign}
    />
  );
}
const image = (initial: Project, notice?: ReactNode) =>
  mount(() => <ImageScreen initial={initial} notice={notice} />);
const tejido = (initial: Fabric) => mount(() => <FabricScreen initial={initial} />);

/** Teléfono: lo que no es avanzar vive en la hoja de ⋯. */
function asPhone() {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

function photo(position: number, extra: Partial<Project> = {}): Project {
  const p = defaultProject();
  return {
    ...p,
    settings: { ...p.settings, cols: 3, rows: 2, start: "br" },
    pattern: { cols: 3, rows: 2, cells: [0, 0, 0, 0, 0, 0] },
    palette: [{ id: "a", hex: "#ffffff", name: "Blanco" }],
    progress: { mode: "row", step: 1, position },
    ...extra,
  } as Project;
}

const six = (): Fabric =>
  circle(
    [["alto"], 12],
    [["alto"], 24],
    [["alto"], 36],
    [["alto"], 48],
    [["alto"], 60],
    [["alto"], 72],
  );
const at = (f: Fabric, progress: Partial<Fabric["progress"]>): Fabric => ({
  ...f,
  progress: { ...f.progress, ...progress },
});

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const next = () => click("Siguiente");
const previous = () => click("Anterior");
const box = () => document.querySelector(".knit-box")!;
const said = () => box().textContent;
const arrow = () => box().querySelector(".knit-side")!.textContent;
const key = (name: string, target: Element | Window = window) =>
  fireEvent.keyDown(target, { key: name });
const select = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const mode = (value: string) => select("Avanzar por", value);
const field = (name: string) => screen.getByRole<HTMLInputElement>("spinbutton", { name });
function goTo(value: string, label = "Ir a otra vuelta") {
  fireEvent.change(field(label), { target: { value } });
  fireEvent.blur(field(label));
}
const note = (name: string) => screen.getByLabelText<HTMLTextAreaElement>(name);
const timer = () => screen.getByRole("timer", { name: "Tiempo de tejido" }).textContent;
const notes = () => screen.getByRole("list", { name: "Notas y marcas" });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function stubWakeLock() {
  let held = 0;
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: {
      request: async () => {
        held++;
        const lock = new EventTarget();
        return Object.assign(lock, {
          release: async () => {
            held--;
            lock.dispatchEvent(new Event("release"));
          },
        });
      },
    },
  });
  return () => held;
}

describe("la pantalla", () => {
  it("Anterior y Siguiente están siempre, y Siguiente cierra al terminar", async () => {
    await image(photo(0));
    expect(button("Anterior")).toBeDisabled();
    expect(button("Siguiente")).toBeEnabled();
    expect(screen.getByText("0%")).toBeTruthy();
    next();
    expect(screen.getByText("50%")).toBeTruthy();
    next();
    expect(said()).toContain("¡Lo hiciste!");
    expect(button("Siguiente")).toBeDisabled();
    expect(button("Anterior")).toBeEnabled();
    cleanup();
    await tejido(at(six(), { round: 5 }));
    next();
    expect(said()).toContain("¡Tejido terminado!");
    expect(button("Siguiente")).toBeDisabled();
    click("Volver al menú");
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("el paso estrena caja, para que el desplazamiento empiece arriba", async () => {
    await image(photo(0));
    const first = box();
    next();
    expect(box()).not.toBe(first);
  });

  it("⋯ reúne todo lo que no es avanzar", async () => {
    asPhone();
    const rows = [
      "Avanzar por",
      "Tiempo",
      "Nota",
      "Volver a cambiar el diseño",
      "Seguir tejiendo",
      "Marcas",
      "Hilo por color",
      "Avisos",
      "Reiniciar",
    ];
    await image(photo(0));
    expect(screen.queryByText("Tiempo")).toBeNull();
    click("Más");
    let sheet = screen.getByRole("dialog").textContent!;
    for (const row of [...rows, "Ir a otra fila", "Orden de lectura"]) expect(sheet).toContain(row);
    cleanup();
    await tejido(six());
    click("Más");
    sheet = screen.getByRole("dialog").textContent!;
    for (const row of [...rows, "Ir a otra vuelta"]) expect(sheet).toContain(row);
    expect(sheet).not.toContain("Orden de lectura");
  });

  it("en escritorio está todo a la vista, sin ⋯", async () => {
    await image(photo(0));
    expect(screen.queryByRole("button", { name: "Más" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Seguir tejiendo" })).toBeNull();
    expect(screen.getByRole("timer")).toBeTruthy();
    expect(button("Reiniciar progreso")).toBeTruthy();
  });

  it("Reiniciar pregunta antes", async () => {
    asPhone();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await image(photo(3));
    click("Más");
    click("Reiniciar progreso");
    expect(confirm).toHaveBeenCalledWith("¿Reiniciar el progreso del tejido?");
    expect(project.progress.position).toBe(3);
    confirm.mockReturnValue(true);
    click("Reiniciar progreso");
    expect(project.progress.position).toBe(0);
  });

  it("Cambiar el diseño cierra la hoja y luego sale", async () => {
    asPhone();
    let open: string | undefined = "sin llamar";
    onDesign.mockImplementation(() => void (open = router.history.location.state.sheet));
    await image(photo(0));
    click("Más");
    expect(router.history.location.state.sheet).toBe("mas");
    click("Diseñar");
    await waitFor(() => expect(onDesign).toHaveBeenCalledOnce());
    expect(open).toBeUndefined();
  });

  it("Seguir tejiendo cierra la hoja", async () => {
    asPhone();
    await image(photo(0));
    click("Más");
    click("Seguir tejiendo");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onDesign).not.toHaveBeenCalled();
  });

  it("tocar la nota abre la hoja en Nota", async () => {
    asPhone();
    await image(photo(0, { lineNotes: { f3: { text: "Aumento al final" } } }));
    click(/Aumento al final/);
    const dialog = await screen.findByRole("dialog");
    const textarea = within(dialog).getByLabelText("Nota de la fila 1");
    await waitFor(() => expect(document.activeElement).toContainElement(textarea));
    expect(document.activeElement).not.toBe(dialog);
  });

  it("tocar un aviso abre la hoja en Avisos, con todos los de la vuelta", async () => {
    asPhone();
    const piece = circle([["alto"], 12], [["alto"], 60]);
    const found = fabricWarnings(piece)[1]!;
    await tejido(at(piece, { round: 1 }));
    click(/^Aviso:/);
    const list = await screen.findByRole("list", { name: "Avisos" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(found.length);
    await waitFor(() => expect(document.activeElement).toContainElement(list));
  });

  it("muestra lo que quien la usa tenga que avisar", async () => {
    await image(photo(0), <p>El patrón cambió</p>);
    expect(screen.getByText("El patrón cambió")).toBeTruthy();
  });

  it("sin patrón no hay nada que tejer y lleva a diseñar", async () => {
    const held = stubWakeLock();
    await image(photo(0, { pattern: null }));
    expect(screen.getByText("Tu tejido empieza con un patrón")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Siguiente" })).toBeNull();
    expect(held()).toBe(0);
    click("Diseñar");
    expect(onDesign).toHaveBeenCalledOnce();
    Reflect.deleteProperty(navigator, "wakeLock");
  });
});

describe("varios avisos", () => {
  // jsdom no mide: se simulan el alto del contenido y el del sitio disponible.
  const heights = (content: number, room: number) => {
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(function (this: Element) {
      return this.classList.contains("knit-alerts") ? content : 0;
    });
    vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(function (this: Element) {
      return this.classList.contains("knit-canvas") ? room : 0;
    });
  };

  it("dice que hay más cuando no caben", async () => {
    heights(400, 237);
    await image(photo(0), <div className="work-alert">Uno</div>);
    const canvas = document.querySelector<HTMLElement>(".knit-canvas")!;
    expect(within(canvas).getByText("Desliza para ver más")).toBeTruthy();
  });

  it("no lo dice cuando caben", async () => {
    heights(118, 237);
    await image(photo(0), <div className="work-alert">Uno</div>);
    const canvas = document.querySelector<HTMLElement>(".knit-canvas")!;
    expect(within(canvas).queryByText("Desliza para ver más")).toBeNull();
  });
});

describe("el teclado en pantalla", () => {
  it("vuelve a mostrar el campo enfocado cuando el teclado achica la vista", async () => {
    asPhone();
    const viewport = new EventTarget();
    vi.stubGlobal("visualViewport", viewport);
    await image(photo(0));
    click("Más");
    const field = await screen.findByLabelText<HTMLTextAreaElement>("Nota de la fila 1");
    const shown = vi.fn();
    field.scrollIntoView = shown;
    act(() => field.focus());
    act(() => void viewport.dispatchEvent(new Event("resize")));
    expect(shown).toHaveBeenCalledWith({ block: "nearest" });
  });
});

describe("el teclado", () => {
  it("la flecha derecha avanza; el espacio sobre un botón no avanza dos veces", async () => {
    await image(photo(0));
    expect(key("ArrowRight", document.body)).toBe(false);
    expect(project.progress.position).toBe(3);
    // true: la acción propia del botón sigue en pie y nada más se mueve.
    expect(key(" ", button("Reiniciar progreso"))).toBe(true);
    expect(key("Enter", button("Siguiente"))).toBe(true);
    expect(project.progress.position).toBe(3);
  });

  it("el espacio sin nada enfocado avanza", async () => {
    await image(photo(0));
    expect(key(" ", document.body)).toBe(false);
    expect(project.progress.position).toBe(3);
  });

  it("no avanza detrás de la hoja abierta", async () => {
    asPhone();
    await image(photo(0));
    click("Más");
    key("ArrowRight", document.body);
    key(" ", document.body);
    expect(project.progress.position).toBe(0);
  });

  it("deja la instrucción que se desplaza para quien la lee", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(500);
    await image(photo(0));
    const region = screen.getByRole("region", { name: "Instrucción" });
    expect(key(" ", region)).toBe(true);
    expect(key("ArrowRight", region)).toBe(true);
    expect(project.progress.position).toBe(0);
  });
});

describe("foto: orden de lectura", () => {
  it("cambia el origen de filas y columnas por separado y conserva la cuenta", async () => {
    await image(photo(3));
    select(/Orden de las filas/, "t");
    expect(project.settings.start).toBe("tr");
    select(/Orden de las columnas/, "l");
    expect(project.settings.start).toBe("tl");
    expect(project.progress.position).toBe(3);
  });
  it("explica el efecto en el progreso solo cuando ya se empezó", async () => {
    await image(photo(0));
    expect(screen.queryByText(/Al cambiar el orden/)).toBeNull();
    cleanup();
    await image(photo(3));
    expect(screen.getByText(/Al cambiar el orden/)).toBeTruthy();
  });
});

describe("foto: saltos", () => {
  it("no mueve el progreso mientras se escribe el número", async () => {
    await image(photo(4));
    fireEvent.change(field("Ir a otra fila"), { target: { value: "" } });
    expect(project.progress.position).toBe(4);
    fireEvent.blur(field("Ir a otra fila"));
    expect(project.progress.position).toBe(4);
    expect(field("Ir a otra fila").value).toBe("2");
  });
  it("conserva la posición exacta si la fila no cambia", async () => {
    await image(photo(4));
    fireEvent.focus(field("Ir a otra fila"));
    fireEvent.blur(field("Ir a otra fila"));
    expect(project.progress.position).toBe(4);
  });
  it("salta al confirmar el número", async () => {
    await image(photo(4));
    fireEvent.change(field("Ir a otra fila"), { target: { value: "1" } });
    expect(project.progress.position).toBe(4);
    fireEvent.blur(field("Ir a otra fila"));
    expect(project.progress.position).toBe(0);
  });
  it("avanza por grupos del tamaño elegido", async () => {
    await image(photo(0));
    mode("stitch");
    click("3");
    expect(project.progress.step).toBe(3);
    select("Salto personalizado", "99");
    expect(project.progress.step).toBe(6);
    select("Salto personalizado", "2");
    next();
    expect(project.progress.position).toBe(2);
  });
});

describe("foto: deshacer el último avance", () => {
  it("vuelve al punto exacto, también con el teclado", async () => {
    await image(photo(1));
    next();
    expect(project.progress.position).toBe(3);
    previous();
    expect(project.progress.position).toBe(1);
    key("ArrowRight", document.body);
    key("ArrowLeft", document.body);
    expect(project.progress.position).toBe(1);
  });
  it("sobrevive a salir de Tejer y volver", async () => {
    await image(photo(1));
    next();
    cleanup();
    await image(project);
    previous();
    expect(project.progress.position).toBe(1);
  });
  it.each([
    ["the line", "Ir a otra fila", "1"],
    ["the mode", "Avanzar por", "stitch"],
    ["the row order", "Orden de las filas", "t"],
  ])("empieza de nuevo tras cambiar a mano: %s", async (_, label, value) => {
    await image(photo(5, { progress: { mode: "row", step: 1, position: 5, trail: [1, 4] } }));
    const control = screen.getByLabelText(new RegExp(`^${label}`));
    fireEvent.change(control, { target: { value } });
    fireEvent.blur(control);
    expect(project.progress.trail ?? []).toEqual([]);
  });
});

describe("foto: dirección", () => {
  async function arrows(
    reading: "diagonal" | "zigzag",
    start: Corner,
    by: "row" | "col",
    positions: number[],
  ) {
    const found = [];
    for (const position of positions) {
      const p = photo(position);
      await image({
        ...p,
        settings: { ...p.settings, reading, start },
        progress: { ...p.progress, mode: by },
      });
      found.push(arrow());
      cleanup();
    }
    return found;
  }
  // Las diagonales de 3x2 tienen 1, 2, 2 y 1 puntos: empiezan en 0, 1, 3 y 5.
  it.each([
    ["br", "↗", "↙"],
    ["bl", "↖", "↘"],
    ["tr", "↘", "↖"],
    ["tl", "↙", "↗"],
  ] as const)("sigue las diagonales desde la esquina %s", async (start, second, third) => {
    expect(await arrows("diagonal", start, "row", [1, 3])).toEqual([second, third]);
  });
  it("no muestra dirección en una línea de un solo punto", async () => {
    expect(await arrows("diagonal", "br", "row", [0, 5])).toEqual(["", ""]);
  });
  it("sigue filas y columnas", async () => {
    expect(await arrows("zigzag", "br", "row", [0, 3])).toEqual(["←", "→"]);
    expect(await arrows("zigzag", "br", "col", [0, 2])).toEqual(["↑", "↓"]);
  });
});

describe("foto: pantalla encendida", () => {
  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(navigator, "wakeLock");
  });
  it("sigue encendida mientras quedan puntos y lo dice", async () => {
    const held = stubWakeLock();
    await image(photo(3));
    expect(await screen.findByText(/La pantalla seguirá encendida/)).toBeTruthy();
    expect(held()).toBe(1);
    next();
    await waitFor(() => expect(held()).toBe(0));
    expect(screen.queryByText(/La pantalla seguirá encendida/)).toBeNull();
  });
});

describe("foto: notas y marcas", () => {
  it("guarda una nota por fila y la muestra al llegar", async () => {
    await image(photo(0));
    fireEvent.change(note("Nota de la fila 1"), { target: { value: "Aumento al final" } });
    next();
    expect(note("Nota de la fila 2").value).toBe("");
    expect(said()).not.toContain("Aumento");
    previous();
    expect(note("Nota de la fila 1").value).toBe("Aumento al final");
    expect(said()).toContain("Aumento al final");
  });
  it("marca y desmarca la fila actual", async () => {
    await image(photo(0));
    const mark = () => button("Marcar fila 1");
    expect(mark().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(mark());
    expect(mark().getAttribute("aria-pressed")).toBe("true");
    expect(project.lineNotes).toEqual({ f3: { marked: true } });
    fireEvent.click(mark());
    expect(project.lineNotes).toBeUndefined();
  });
  it("lista las filas anotadas y va a ellas", async () => {
    const lineNotes = { f0: { text: "Cambiar aguja" }, c1: { text: "Otra lectura" } };
    await image(photo(0, { lineNotes }));
    expect(screen.queryByText("Otra lectura")).toBeNull();
    fireEvent.click(within(notes()).getByRole("button", { name: /Fila 2.*Cambiar aguja/ }));
    expect(project.progress.position).toBe(3);
    expect(note("Nota de la fila 2").value).toBe("Cambiar aguja");
  });
  it("un espacio en la nota no avanza", async () => {
    await image(photo(0));
    key(" ", note("Nota de la fila 1"));
    expect(project.progress.position).toBe(0);
  });
  it("filas y columnas tienen notas separadas", async () => {
    await image(
      photo(0, {
        lineNotes: { f3: { text: "De fila" } },
        progress: { mode: "col", step: 1, position: 0 },
      }),
    );
    expect(note("Nota de la columna 1").value).toBe("");
  });
});

describe("foto: tiempo de tejido", () => {
  async function timed(initial: Project) {
    await image(initial);
    vi.useFakeTimers();
  }
  it("abre en pausa con el tiempo ya dedicado", async () => {
    await timed(photo(0, { workedSeconds: 3725 }));
    await wait(5000);
    expect(timer()).toBe("1:02:05");
  });
  it("cuenta de Empezar a Pausar y lo guarda en el proyecto", async () => {
    await timed(photo(0, { workedSeconds: 60 }));
    click("Empezar");
    await wait(5000);
    expect(timer()).toBe("0:01:05");
    click("Pausar");
    await wait(5000);
    expect(timer()).toBe("0:01:05");
    expect(project.workedSeconds).toBe(65);
  });
  it("se detiene al terminar y sigue si se deshace", async () => {
    await timed(photo(3));
    click("Empezar");
    await wait(2000);
    next();
    await wait(5000);
    expect(timer()).toBe("0:00:02");
    expect(screen.queryByRole("button", { name: "Pausar" })).toBeNull();
    previous();
    await wait(3000);
    expect(timer()).toBe("0:00:05");
  });
  it("vuelve a cero solo tras confirmar", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await image(photo(3, { workedSeconds: 60 }));
    click("Poner a cero");
    expect(project.workedSeconds).toBe(60);
    confirm.mockReturnValue(true);
    click("Poner a cero");
    expect(project.workedSeconds).toBeUndefined();
    expect(project.progress.position).toBe(3);
    expect(screen.queryByRole("button", { name: "Poner a cero" })).toBeNull();
  });
  it("reiniciar el progreso conserva el tiempo", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await image(photo(3, { workedSeconds: 60 }));
    click("Reiniciar progreso");
    expect(project.progress.position).toBe(0);
    expect(project.workedSeconds).toBe(60);
  });
  it("tras empezar con el puntero, el espacio avanza en vez de pausar", async () => {
    await image(photo(0));
    button("Empezar").focus();
    fireEvent.click(button("Empezar"), { detail: 1 });
    expect(document.activeElement).toBe(document.body);
  });
});

describe("tejido: los pasos", () => {
  it("dice qué tejer y va adelante y atrás", async () => {
    await tejido(six());
    expect(said()).toContain("Vuelta 1 de 6");
    expect(said()).toContain("Vuelta 1: 12 altos");
    expect(button("Anterior")).toBeDisabled();
    next();
    expect(said()).toContain("Vuelta 2 de 6");
    previous();
    expect(said()).toContain("Vuelta 1 de 6");
  });

  it("por vueltas dice también cómo empezar, subir, cerrar y girar", async () => {
    await tejido(six());
    expect(said()).toContain("Haz un anillo mágico");
    expect(said()).toContain("cadenas para subir");
    expect(said()).toContain("Cierra con punto raso");
    cleanup();
    await tejido(rect(10, [["alto"], 10], [["alto"], 10]));
    expect(said()).toContain("Fila 1 de 2");
    expect(said()).toContain("Teje 10 cadenas");
    expect(said()).toContain("Gira la labor");
    expect(screen.getByText("De derecha a izquierda")).toBeTruthy();
    next();
    expect(screen.getByText("De izquierda a derecha")).toBeTruthy();
    expect(said()).not.toContain("Gira la labor");
  });

  it("cuenta los puntos hechos", async () => {
    await tejido(at(six(), { round: 1 }));
    expect(screen.getByText("12 de 252 puntos")).toBeTruthy();
    expect(screen.getByRole("progressbar")).toHaveProperty("value", 12);
  });

  it("conserva el sitio al cambiar de modo", async () => {
    await tejido(six());
    next();
    mode("stitch");
    expect(said()).toContain("Vuelta 2 de 6");
    next();
    next();
    const { done } = fabric.progress;
    mode("group");
    expect(fabric.progress.round).toBe(1);
    expect(fabric.progress.done).toBeLessThanOrEqual(done);
    expect(said()).toContain("Vuelta 2 de 6");
    mode("round");
    expect(said()).toContain("Vuelta 2: 24 altos");
  });

  it("salta a una vuelta y reinicia preguntando", async () => {
    await tejido(six());
    goTo("5");
    expect(said()).toContain("Vuelta 5 de 6");
    goTo("99");
    expect(said()).toContain("Vuelta 6 de 6");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    click("Reiniciar progreso");
    expect(said()).toContain("Vuelta 6 de 6");
    confirm.mockReturnValue(true);
    click("Reiniciar progreso");
    expect(said()).toContain("Vuelta 1 de 6");
  });

  it("se mueve con flechas y espacio, pero no desde campos ni con espacio en un botón", async () => {
    await tejido(six());
    expect(key("ArrowRight")).toBe(false);
    expect(key("ArrowDown")).toBe(false);
    expect(key(" ")).toBe(false);
    expect(said()).toContain("Vuelta 4 de 6");
    key("ArrowLeft");
    key("ArrowUp");
    expect(said()).toContain("Vuelta 2 de 6");
    key("ArrowRight", field("Ir a otra vuelta"));
    key(" ", screen.getByRole("combobox", { name: "Avanzar por" }));
    key("ArrowRight", screen.getByRole("textbox"));
    key(" ", button("Siguiente"));
    expect(said()).toContain("Vuelta 2 de 6");
    key("ArrowRight", button("Siguiente"));
    expect(said()).toContain("Vuelta 3 de 6");
  });

  it("muestra los avisos de la vuelta actual", async () => {
    const piece = circle([["alto"], 12], [["alto"], 60]);
    const [warning] = fabricWarnings(piece)[1]!;
    await tejido(piece);
    expect(screen.queryByText(warningText(warning!))).toBeNull();
    next();
    const list = screen.getByRole("list", { name: "Avisos" });
    expect(within(list).getByText(warningText(warning!))).toBeTruthy();
    expect(said()).toContain(warningText(warning!));
  });

  it("lista dos avisos iguales de la misma vuelta sin repetir claves", async () => {
    const piece = circle([["alto"], 12], [["alto"], 24], [["alto"], 36]);
    piece.rounds[1]!.changes = { 4: "abanico", 16: "abanico" };
    const found = fabricWarnings(piece)[1]!;
    const zones = found.filter((w) => w.kind === "zone").map(warningText);
    expect(zones).toHaveLength(2);
    expect(zones[1]).toBe(zones[0]);
    const errors = vi.spyOn(console, "error");
    await tejido(at(piece, { round: 1 }));
    const items = () =>
      within(screen.getByRole("list", { name: "Avisos" })).queryAllByRole("listitem");
    expect(items()).toHaveLength(found.length);
    expect(errors).not.toHaveBeenCalled();
  });

  it("los llama filas en un rectángulo", async () => {
    const piece = rect(10, [["alto"], 10], [["alto"], 7]);
    const warning = fabricWarnings(piece)[1]!.find((w) => w.kind === "repeats")!;
    expect(warningText(warning)).toContain("vuelta");
    await tejido(at(piece, { round: 1 }));
    const list = screen.getByRole("list", { name: "Avisos" });
    expect(within(list).getByText(warningText(warning).replace("vuelta", "fila"))).toBeTruthy();
  });

  it("teje el tapete de muestra hasta el final por grupos", async () => {
    await tejido(sampleDoily());
    mode("group");
    // El botón se busca una sola vez: buscarlo en cada paso hace la prueba muy lenta.
    const forward = button("Siguiente");
    let steps = 0;
    while (fabric.progress.round < 11 && steps < 2000) {
      fireEvent.click(forward);
      steps++;
    }
    expect(said()).toContain("¡Tejido terminado!");
    expect(fabric.progress).toEqual({ mode: "group", round: 11, done: 0 });
    expect(forward).toBeDisabled();
    const bar = screen.getByRole<HTMLProgressElement>("progressbar");
    expect(bar.value).toBe(bar.max);
    previous();
    expect(said()).toContain("Vuelta 11 de 11");
  }, 20000);
});

describe("tejido: las notas", () => {
  const edit = (fn: (f: Fabric) => Edit) =>
    act(() =>
      changeFabric((f) => {
        const result = fn(f);
        if (!result.ok) throw new Error(result.reason);
        return result.fabric;
      }),
    );
  const written = () => screen.getByRole<HTMLTextAreaElement>("textbox");

  it("siguen con su vuelta si se añade o borra una anterior", async () => {
    await tejido(six());
    goTo("3");
    fireEvent.change(written(), { target: { value: "cambiar de color" } });
    click("Marcar vuelta 3");
    expect(fabric.lineNotes).toEqual({ v3: { text: "cambiar de color", marked: true } });

    edit((f) => duplicateRound(f, 0));
    expect(within(notes()).getByRole("button").textContent).toBe("Vuelta 4cambiar de color");
    fireEvent.click(within(notes()).getByRole("button"));
    expect(written().value).toBe("cambiar de color");

    edit((f) => deleteRound(f, 0));
    edit((f) => deleteRound(f, 0));
    expect(within(notes()).getByRole("button").textContent).toBe("Vuelta 2cambiar de color");
    fireEvent.click(within(notes()).getByRole("button"));
    expect(said()).toContain("Vuelta 2 de 5");
    expect(written().value).toBe("cambiar de color");
  });
});

describe("tejido: la sesión", () => {
  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(navigator, "wakeLock");
  });
  it("para el reloj y deja dormir la pantalla al terminar", async () => {
    const held = stubWakeLock();
    await tejido(at(six(), { round: 5 }));
    await waitFor(() => expect(held()).toBe(1));
    vi.useFakeTimers();
    click("Empezar");
    await wait(3000);
    expect(timer()).toBe("0:00:03");
    next();
    await act(async () => {});
    expect(said()).toContain("¡Tejido terminado!");
    expect(held()).toBe(0);
    expect(screen.queryByRole("button", { name: /^(Empezar|Pausar)$/ })).toBeNull();
    await wait(60000);
    expect(timer()).toBe("0:00:03");
    expect(fabric.workedSeconds).toBe(3);
  });
});

describe("tejido: repintar las marcas", () => {
  // El lienzo de las marcas es el que va sobre el dibujo.
  const paints = () =>
    contexts.get(screen.getByRole("img").nextElementSibling as HTMLCanvasElement)!.calls.length;

  it("no las toca mientras corre el reloj o se escribe una nota", async () => {
    await tejido(six());
    vi.useFakeTimers();
    click("Empezar");
    const before = paints();
    await wait(3000);
    expect(timer()).toBe("0:00:03");
    expect(paints()).toBe(before);
    fireEvent.change(note("Nota de la vuelta 1"), { target: { value: "cambiar de color" } });
    click("Marcar vuelta 1");
    expect(paints()).toBe(before);
  });

  it("las repinta cuando avanza el paso", async () => {
    await tejido(six());
    const before = paints();
    next();
    expect(paints()).toBeGreaterThan(before);
  });
});

describe("foto: proporciones del dibujo", () => {
  it.each([
    ["usa la puntada con que se hizo el patrón", true, "sc"],
    ["sin madeFor usa los ajustes actuales", false, "filet"],
  ] as const)("%s", async (_, noted, drawnAs) => {
    const made = photo(0);
    const { madeFor, ...rest } = made.pattern!;
    await image({
      ...made,
      settings: { ...made.settings, stitch: "filet" },
      pattern: noted ? { ...rest, madeFor: { ...madeFor!, stitch: "sc" } } : rest,
    });
    expect(canvas.ratio).toBe(physicalRatio({ ...made.settings, stitch: drawnAs }));
  });
});
