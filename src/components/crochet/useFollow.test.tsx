// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { expand } from "@/lib/crochet/fabric/expand";
import { currentStep } from "@/lib/crochet/fabric/steps";
import { fabricWarnings } from "@/lib/crochet/fabric/warnings";
import { stubCanvas } from "./fabric/canvas-stubs";
import { FabricCanvas } from "./fabric/FabricCanvas";
import { PatternCanvas } from "./PatternCanvas";
import { useFollow, type Box } from "./useFollow";

const box = (x: number, y = 0): Box => ({ x, y, width: 10, height: 10 });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useFollow", () => {
  const start = () =>
    renderHook((p: { target: Box | null; key: number }) => useFollow(p.target, p.key), {
      initialProps: { target: box(0) as Box | null, key: 1 },
    });

  it("sigue al avanzar", () => {
    const { result, rerender } = start();
    rerender({ target: box(50), key: 2 });
    expect(result.current.following).toBe(true);
    expect(result.current.view).toEqual(box(50));
  });

  it("deja de seguir cuando la persona mueve el dibujo", () => {
    const { result, rerender } = start();
    act(() => result.current.moved());
    rerender({ target: box(50), key: 1 });
    expect(result.current.following).toBe(false);
    expect(result.current.view).toEqual(box(0));
  });

  it("vuelve a seguir con el paso siguiente", () => {
    const { result, rerender } = start();
    act(() => result.current.moved());
    rerender({ target: box(50), key: 2 });
    expect(result.current.following).toBe(true);
    // Volver al paso donde se movió no recupera la vista soltada.
    rerender({ target: box(0), key: 1 });
    expect(result.current.following).toBe(true);
  });

  it("vuelve a seguir con Centrar", () => {
    const { result, rerender } = start();
    act(() => result.current.moved());
    rerender({ target: box(50), key: 1 });
    act(() => result.current.center());
    expect(result.current.following).toBe(true);
    expect(result.current.view).toEqual(box(50));
  });

  it("cambiar solo el tamaño de la caja no la descentra", () => {
    const { result, rerender } = start();
    rerender({ target: { x: 0, y: 0, width: 30, height: 40 }, key: 1 });
    expect(result.current.following).toBe(true);
    expect(result.current.view).toEqual({ x: 0, y: 0, width: 30, height: 40 });
  });
});

describe("el lienzo que sigue el paso", () => {
  const cols = 40;
  const palette = [{ id: "a", name: "A", hex: "#000000" }];
  const draw = (active: number[] | undefined, follow = true, rows = 40) => (
    <PatternCanvas
      pattern={{ cols, rows, cells: Array<number>(cols * rows).fill(0) }}
      palette={palette as never}
      start="br"
      {...(active && { active })}
      follow={follow}
    />
  );
  const view = () => {
    const content = document.querySelector<HTMLElement>(".pattern-content")!;
    const [x, y, scale] = content.style.transform.match(/-?[\d.]+/g)!.map(Number);
    return { x: x!, y: y!, scale: scale! };
  };
  /** Dónde queda en la pantalla el centro de una casilla. */
  const at = (i: number) => {
    const { x, y, scale } = view();
    return [x + ((i % cols) * 10 + 5) * scale, y + (Math.floor(i / cols) * 11.5 + 5.75) * scale];
  };
  const centred = (i: number) => {
    expect(at(i)[0]).toBeCloseTo(300);
    expect(at(i)[1]).toBeCloseTo(275); // sin contar los botones de abajo
  };
  const drag = (by: number) => {
    const canvas = screen.getByLabelText("Cuadrícula del patrón");
    fireEvent.mouseDown(canvas, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { buttons: 1, clientX: 100 + by, clientY: 100 });
    fireEvent.mouseUp(window, { clientX: 100 + by, clientY: 100 });
  };
  const button = () => screen.queryByRole("button", { name: "Centrar" });

  beforeEach(() => {
    stubCanvas();
    for (const side of ["clientWidth", "clientHeight", "offsetWidth", "offsetHeight"] as const)
      vi.spyOn(HTMLElement.prototype, side, "get").mockReturnValue(600);
  });

  it("centra el paso y vuelve a centrar el siguiente", () => {
    const { rerender } = render(draw([1599]));
    centred(1599);
    expect(view().scale).toBe(0.72);
    rerender(draw([0]));
    centred(0);
    expect(button()).toBeNull();
  });

  it("aleja lo justo cuando el paso no cabe, y recupera la escala después", () => {
    // Del primer punto de la primera fila al de la fila 81: 931,5 px de alto.
    const { rerender } = render(draw([0, 80 * cols], true, 100));
    expect(view().scale).toBeCloseTo((600 - 12 - 62) / (81 * 11.5));
    rerender(draw([0], true, 100));
    expect(view().scale).toBe(0.72);
  });

  it("un toque no lo suelta; arrastrar sí, hasta Centrar", () => {
    render(draw([1599]));
    drag(3);
    expect(button()).toBeNull();
    drag(80);
    expect(at(1599)[0]).not.toBeCloseTo(300);
    fireEvent.click(button()!);
    centred(1599);
    expect(button()).toBeNull();
  });

  it("Centrar patrón también lo suelta, y el paso siguiente vuelve a seguir", () => {
    const { rerender } = render(draw([1599]));
    fireEvent.click(screen.getByRole("button", { name: "Centrar patrón" }));
    expect(button()).not.toBeNull();
    rerender(draw([0]));
    centred(0);
    expect(button()).toBeNull();
  });

  it("Acercar no descentra el paso ni lo suelta", async () => {
    render(draw([1599]));
    fireEvent.click(screen.getByRole("button", { name: "Acercar" }));
    await vi.waitFor(() => {
      expect(view().scale).toBeGreaterThan(1);
      centred(1599);
    });
    expect(button()).toBeNull();
  });

  it("sin paso no ofrece Centrar", () => {
    render(draw(undefined));
    drag(80);
    expect(button()).toBeNull();
  });

  it("sin paso, al cambiar de tamaño vuelve a centrar el dibujo entero", () => {
    const resized: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resized.push(callback);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    render(draw(undefined));
    const before = view();
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(400);
    act(() => resized.forEach((callback) => callback()));
    // La superficie y el dibujo miden aquí 400: centrado queda en (400 - 400 × 0,72) / 2.
    expect(before.x).toBeCloseTo(84);
    expect(view().x).toBeCloseTo(56);
  });

  it("sin follow se comporta como antes", () => {
    render(draw([1599], false));
    drag(80);
    expect(button()).toBeNull();
  });
});

describe("el tejido que sigue el paso", () => {
  const fabric = sampleDoily();
  const expanded = expand(fabric);
  const warnings = fabricWarnings(fabric, expanded);
  // El primer paso de cada vuelta es la cadena para subir, que no tiene puntos: se toma el segundo.
  const step = (round: number) =>
    currentStep({ ...fabric, progress: { mode: "stitch", round, done: 1 } }, expanded)!;
  const draw = (round: number) => (
    <FabricCanvas {...{ fabric, expanded, warnings }} step={step(round)} follow />
  );
  const transform = () =>
    document.querySelector<HTMLElement>(".react-transform-component")!.style.transform;

  beforeEach(() => {
    stubCanvas();
    for (const side of ["clientWidth", "clientHeight", "offsetWidth", "offsetHeight"] as const)
      vi.spyOn(HTMLElement.prototype, side, "get").mockReturnValue(600);
  });

  it("recentra al avanzar, y Ver todo lo suelta hasta Centrar", () => {
    const { rerender } = render(draw(1));
    const first = transform();
    rerender(draw(10));
    const last = transform();
    expect(last).not.toBe(first);
    fireEvent.click(screen.getByRole("button", { name: "Ver todo" }));
    fireEvent.click(screen.getByRole("button", { name: "Centrar" }));
    expect(transform()).toBe(last);
    expect(screen.queryByRole("button", { name: "Centrar" })).toBeNull();
  });
});
