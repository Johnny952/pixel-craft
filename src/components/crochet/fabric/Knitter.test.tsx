import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteRound, duplicateRound, sampleDoily, type Edit } from "@/lib/crochet/fabric/edit";
import { circle, rect } from "@/lib/crochet/fabric/fixtures";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { fabricWarnings, warningText } from "@/lib/crochet/fabric/warnings";
import { stubCanvas } from "./canvas-stubs";
import { Knitter } from "./Knitter";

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

let current: Fabric;
let change: (fn: (f: Fabric) => Fabric) => void;
function Stateful({ initial }: { initial: Fabric }) {
  const [fabric, set] = useState(initial);
  current = fabric;
  change = (fn) => set(fn);
  return <Knitter fabric={fabric} track={change} />;
}
const setup = (initial: Fabric) => render(<Stateful initial={initial} />);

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
const next = () => click(/^Siguiente/);
const previous = () => click("Anterior");
const strip = () => screen.getByRole("region", { name: "Paso actual" });
const said = () => strip().textContent;
const mode = (value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Modo de avance" }), {
    target: { value },
  });
function goTo(value: string, label = "Ir a vuelta") {
  const field = screen.getByRole("spinbutton", { name: label });
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
}
const edit = (fn: (f: Fabric) => Edit) =>
  act(() =>
    change((f) => {
      const result = fn(f);
      if (!result.ok) throw new Error(result.reason);
      return result.fabric;
    }),
  );

describe("the steps", () => {
  it("says what to crochet and goes forward and back", () => {
    setup(six());
    expect(said()).toContain("Vuelta 1 de 6");
    expect(said()).toContain("Vuelta 1: 12 altos");
    expect(button("Anterior")).toHaveProperty("disabled", true);
    next();
    expect(said()).toContain("Vuelta 2 de 6");
    previous();
    expect(said()).toContain("Vuelta 1 de 6");
  });

  it("also says how to start, climb, join and turn when going round by round", () => {
    setup(six());
    expect(said()).toContain("Haz un anillo mágico");
    expect(said()).toContain("cadenas para subir");
    expect(said()).toContain("Cierra con punto raso");
    cleanup();
    setup(rect(10, [["alto"], 10], [["alto"], 10]));
    expect(said()).toContain("Fila 1 de 2");
    expect(said()).toContain("Teje 10 cadenas");
    expect(said()).toContain("Gira la labor");
    expect(screen.getByText("De derecha a izquierda")).toBeTruthy();
    next();
    expect(screen.getByText("De izquierda a derecha")).toBeTruthy();
    expect(said()).not.toContain("Gira la labor");
  });

  it("counts the stitches done", () => {
    setup(at(six(), { round: 1 }));
    expect(screen.getByText("12 de 252 puntos")).toBeTruthy();
    expect(screen.getByRole("progressbar")).toHaveProperty("value", 12);
  });

  it("keeps the place when the mode changes", () => {
    setup(six());
    next();
    mode("stitch");
    expect(said()).toContain("Vuelta 2 de 6");
    next();
    next();
    const { done } = current.progress;
    mode("group");
    expect(current.progress.round).toBe(1);
    expect(current.progress.done).toBeLessThanOrEqual(done);
    expect(said()).toContain("Vuelta 2 de 6");
    mode("round");
    expect(said()).toContain("Vuelta 2: 24 altos");
  });

  it("jumps to a round and restarts after asking", () => {
    setup(six());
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

  it("moves with the arrows and space, but not from fields or with space on a button", () => {
    setup(six());
    const key = (name: string, target: Element | Window = window) =>
      fireEvent.keyDown(target, { key: name });
    expect(key("ArrowRight")).toBe(false);
    expect(key("ArrowDown")).toBe(false);
    expect(key(" ")).toBe(false);
    expect(said()).toContain("Vuelta 4 de 6");
    key("ArrowLeft");
    key("ArrowUp");
    expect(said()).toContain("Vuelta 2 de 6");
    key("ArrowRight", screen.getByRole("spinbutton", { name: "Ir a vuelta" }));
    key(" ", screen.getByRole("combobox", { name: "Modo de avance" }));
    key("ArrowRight", screen.getByRole("textbox"));
    key(" ", button(/^Siguiente/));
    expect(said()).toContain("Vuelta 2 de 6");
    key("ArrowRight", button(/^Siguiente/));
    expect(said()).toContain("Vuelta 3 de 6");
  });

  it("shows the warnings of the current round", () => {
    const fabric = circle([["alto"], 12], [["alto"], 60]);
    const [warning] = fabricWarnings(fabric)[1]!;
    setup(fabric);
    expect(screen.queryByText(warningText(warning!))).toBeNull();
    next();
    expect(screen.getByText(warningText(warning!))).toBeTruthy();
  });

  it("calls them rows in a rectangle's warnings", () => {
    const fabric = rect(10, [["alto"], 10], [["alto"], 7]);
    const warning = fabricWarnings(fabric)[1]!.find((w) => w.kind === "repeats")!;
    expect(warningText(warning)).toContain("vuelta");
    setup(at(fabric, { round: 1 }));
    expect(screen.getByText(warningText(warning).replace("vuelta", "fila"))).toBeTruthy();
  });

  it("crochets the sample doily to the end group by group", () => {
    setup(sampleDoily());
    mode("group");
    // El botón se busca una sola vez: buscarlo en cada paso hace la prueba muy lenta.
    const forward = button(/^Siguiente/);
    let steps = 0;
    while (current.progress.round < 11 && steps < 2000) {
      fireEvent.click(forward);
      steps++;
    }
    expect(screen.getByText("¡Tejido terminado!")).toBeTruthy();
    expect(current.progress).toEqual({ mode: "group", round: 11, done: 0 });
    expect(button("Completado")).toHaveProperty("disabled", true);
    expect(screen.getByRole("progressbar")).toHaveProperty(
      "value",
      (screen.getByRole("progressbar") as HTMLProgressElement).max,
    );
    previous();
    expect(said()).toContain("Vuelta 11 de 11");
  });
});

describe("the notes", () => {
  const note = () => screen.getByRole("textbox") as HTMLTextAreaElement;

  it("stay with their round when an earlier one is added or deleted", () => {
    setup(six());
    goTo("3");
    fireEvent.change(note(), { target: { value: "cambiar de color" } });
    click("Marcar vuelta 3");
    expect(current.lineNotes).toEqual({ v3: { text: "cambiar de color", marked: true } });
    const list = () => screen.getByRole("list", { name: "Notas y marcas" });

    edit((f) => duplicateRound(f, 0));
    expect(within(list()).getByRole("button").textContent).toBe("Vuelta 4cambiar de color");
    fireEvent.click(within(list()).getByRole("button"));
    expect(note().value).toBe("cambiar de color");

    edit((f) => deleteRound(f, 0));
    edit((f) => deleteRound(f, 0));
    expect(within(list()).getByRole("button").textContent).toBe("Vuelta 2cambiar de color");
    fireEvent.click(within(list()).getByRole("button"));
    expect(said()).toContain("Vuelta 2 de 5");
    expect(note().value).toBe("cambiar de color");
  });
});

describe("the session", () => {
  function stubWakeLock() {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release, addEventListener: () => {} }));
    vi.stubGlobal("navigator", { ...navigator, wakeLock: { request } });
    return { request, release };
  }

  it("stops the timer and lets the screen sleep when the fabric is finished", async () => {
    vi.useFakeTimers();
    const { request, release } = stubWakeLock();
    setup(at(six(), { round: 5 }));
    await act(async () => {});
    expect(request).toHaveBeenCalledOnce();
    click("Empezar");
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const timer = () => screen.getByRole("timer", { name: "Tiempo de tejido" }).textContent;
    expect(timer()).toBe("0:00:03");
    next();
    await act(async () => {});
    expect(screen.getByText("¡Tejido terminado!")).toBeTruthy();
    expect(release).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: /^(Empezar|Pausar)$/ })).toBeNull();
    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(timer()).toBe("0:00:03");
    expect(current.workedSeconds).toBe(3);
  });
});

describe("repainting the marks", () => {
  /** Cuánto se ha pintado sobre el tejido: el lienzo que no es la imagen. */
  // El lienzo de las marcas es el que va sobre el dibujo.
  const paints = () =>
    contexts.get(screen.getByRole("img").nextElementSibling as HTMLCanvasElement)!.calls.length;

  it("leaves them alone while the timer runs or a note is written", () => {
    vi.useFakeTimers();
    setup(six());
    click("Empezar");
    const before = paints();
    act(() => void vi.advanceTimersByTime(3000));
    expect(screen.getByRole("timer").textContent).toBe("0:00:03");
    expect(paints()).toBe(before);
    fireEvent.change(screen.getByRole("textbox", { name: "Nota de la vuelta 1" }), {
      target: { value: "cambiar de color" },
    });
    click("Marcar vuelta 1");
    expect(paints()).toBe(before);
  });

  it("paints them again when the step moves", () => {
    setup(six());
    const before = paints();
    next();
    expect(paints()).toBeGreaterThan(before);
  });
});
