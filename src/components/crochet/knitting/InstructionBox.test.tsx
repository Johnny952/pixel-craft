import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KnittingView } from "@/lib/crochet/knitting";
import { fitText, InstructionBox } from "./InstructionBox";

// jsdom no maqueta: el alto del texto y el de la caja se dicen aquí.
let textHeight: (px: number) => number;
let resize: () => void;
const disconnect = vi.fn();

beforeEach(() => {
  textHeight = () => 0;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = () => act(callback);
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(100);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(function (this: Element) {
    const text = this.querySelector<HTMLElement>("[aria-live]");
    return text ? textHeight(parseFloat(text.style.fontSize)) : 0;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  disconnect.mockClear();
});

const view = (changes: Partial<KnittingView> = {}): KnittingView => ({
  label: "Vuelta 2 de 11",
  instruction: [{ kind: "text", text: "alto en el siguiente punto" }],
  percent: 3,
  finished: false,
  ...changes,
});
const box = (v: KnittingView, onNotice = () => {}) => (
  <InstructionBox view={v} onNotice={onNotice} />
);
const instruction = () => screen.getByText("alto en el siguiente punto").closest("[aria-live]");
const scroller = () => instruction()!.parentElement!;

describe("fitText", () => {
  it("baja de 25 a 18 px y entonces se desplaza", () => {
    expect(fitText(() => true)).toEqual({ px: 25, scroll: false });
    expect(fitText((px) => px <= 20)).toEqual({ px: 20, scroll: false });
    expect(fitText((px) => px <= 18)).toEqual({ px: 18, scroll: false });
    expect(fitText(() => false)).toEqual({ px: 18, scroll: true });
  });
});

describe("InstructionBox", () => {
  it("muestra la etiqueta, la instrucción y lo de antes y después", () => {
    render(box(view({ before: "1 cadena para subir", after: "Gira la labor" })));
    for (const text of ["Vuelta 2 de 11", "1 cadena para subir", "Gira la labor"])
      expect(screen.getByText(text)).toBeInTheDocument();
    expect(instruction()).toHaveTextContent("alto en el siguiente punto");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Desliza para ver más")).toBeNull();
    expect(scroller()).not.toHaveAttribute("tabindex");
  });

  it("muestra muestra, nombre y número de cada color", () => {
    const { container } = render(
      box(
        view({
          instruction: [
            { kind: "color", hex: "#ff0000", name: "Rojo", count: 12 },
            { kind: "color", hex: "#0000ff", name: "Azul", count: 3 },
          ],
        }),
      ),
    );
    expect(screen.getByText("12 Rojo")).toBeInTheDocument();
    expect(screen.getByText("3 Azul")).toBeInTheDocument();
    const swatches = container.querySelectorAll<HTMLElement>(".knit-swatch");
    expect([...swatches].map((s) => s.style.backgroundColor)).toEqual([
      "rgb(255, 0, 0)",
      "rgb(0, 0, 255)",
    ]);
    for (const swatch of swatches) expect(swatch).toHaveAttribute("aria-hidden", "true");
  });

  it("achica solo la instrucción hasta que cabe", () => {
    textHeight = (px) => px * 5;
    render(box(view()));
    expect((instruction() as HTMLElement).style.fontSize).toBe("20px");
    expect(screen.queryByText("Desliza para ver más")).toBeNull();
  });

  it("con scroll dice que hay más y se alcanza con el teclado", () => {
    textHeight = () => 500;
    render(box(view()));
    expect((instruction() as HTMLElement).style.fontSize).toBe("18px");
    expect(screen.getByText("Desliza para ver más")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Instrucción" })).toBe(scroller());
    expect(scroller()).toHaveAttribute("tabindex", "0");
  });

  it("vuelve a medir cuando cambia el tamaño y se desconecta al salir", () => {
    const { unmount } = render(box(view()));
    textHeight = () => 500;
    resize();
    expect(screen.getByText("Desliza para ver más")).toBeInTheDocument();
    textHeight = () => 0;
    resize();
    expect(screen.queryByText("Desliza para ver más")).toBeNull();
    expect((instruction() as HTMLElement).style.fontSize).toBe("25px");
    expect(disconnect).not.toHaveBeenCalled();
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it("vuelve a medir cuando llega la tipografía", () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    render(box(view()));
    textHeight = () => 500;
    act(() => void fonts.dispatchEvent(new Event("loadingdone")));
    expect(screen.getByText("Desliza para ver más")).toBeInTheDocument();
    Reflect.deleteProperty(document, "fonts");
  });

  it.each([
    ["note", "Nota"],
    ["warning", "Aviso"],
  ] as const)("el aviso %s ocupa una línea y se toca", (kind, word) => {
    const onNotice = vi.fn();
    render(box(view({ notice: { kind, text: "Cambia de color" } }), onNotice));
    const button = screen.getByRole("button", { name: `${word}: Cambia de color` });
    fireEvent.click(button);
    expect(onNotice).toHaveBeenCalledOnce();
  });

  it("vuelve arriba al cambiar de paso", () => {
    textHeight = () => 500;
    const { rerender } = render(box(view()));
    scroller().scrollTop = 40;
    rerender(box(view({ label: "Vuelta 3 de 11" })));
    expect(scroller().scrollTop).toBe(0);
  });

  it.each([
    ["la letra agrandada", "30px", 120],
    ["la letra normal", "15px", 0],
  ])("con %s, si se desplaza empieza en la altura %s", (_, fontSize, top) => {
    textHeight = () => 500;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      return { top: this.hasAttribute("aria-live") ? 120 : 0 } as DOMRect;
    });
    const style = document.head.appendChild(document.createElement("style"));
    style.textContent = `.knit-label { font-size: ${fontSize} }`;
    render(box(view()));
    expect(scroller().scrollTop).toBe(top);
    style.remove();
  });

  it("no vuelve arriba si el mismo paso llega en otro objeto", () => {
    textHeight = () => 500;
    const { rerender } = render(box(view()));
    scroller().scrollTop = 40;
    rerender(box(view()));
    resize();
    expect(scroller().scrollTop).toBe(40);
  });
});
