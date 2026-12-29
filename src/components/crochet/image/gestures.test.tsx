import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubCanvas } from "../fabric/canvas-stubs";
import { useGestures } from "./gestures";

const on = {
  onDrag: vi.fn(),
  onDragEnd: vi.fn(),
  onCancel: vi.fn(),
  onPinch: vi.fn(),
  onTap: vi.fn(),
};
function Surface() {
  return <div data-testid="surface" {...useGestures(on)} />;
}
type Kind = "pointerDown" | "pointerMove" | "pointerUp";
const touch = (kind: Kind, pointerId: number, clientX: number, clientY = 100) =>
  fireEvent[kind](screen.getByTestId("surface"), {
    pointerId,
    clientX,
    clientY,
    isPrimary: pointerId === 1,
  });

beforeEach(() => {
  stubCanvas();
  render(<Surface />);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("useGestures", () => {
  it("un dedo arrastra y al soltarlo termina", () => {
    touch("pointerDown", 1, 100);
    touch("pointerMove", 1, 130, 110);
    touch("pointerUp", 1, 130, 110);
    expect(on.onDrag).toHaveBeenCalledWith(30, 10, { x: 130, y: 110 });
    expect(on.onDragEnd).toHaveBeenCalledTimes(1);
    expect(on.onTap).not.toHaveBeenCalled();
  });
  it("un toque sin moverse es un toque, no un arrastre", () => {
    touch("pointerDown", 1, 100);
    touch("pointerMove", 1, 102);
    touch("pointerUp", 1, 102);
    expect(on.onTap).toHaveBeenCalledWith({ x: 102, y: 100 });
    expect(on.onDrag).not.toHaveBeenCalled();
    expect(on.onDragEnd).not.toHaveBeenCalled();
  });
  it("dos dedos que se separan al doble dan escala 2", () => {
    touch("pointerDown", 1, 100);
    touch("pointerDown", 2, 200);
    touch("pointerMove", 1, 50);
    touch("pointerMove", 2, 250);
    const scale = on.onPinch.mock.calls.reduce((total, [s]) => total * s, 1);
    expect(scale).toBeCloseTo(2);
    expect(on.onPinch.mock.calls.at(-1)![1]).toEqual({ x: 150, y: 100 });
    // El punto medio termina donde empezó.
    expect(on.onPinch.mock.calls.reduce((total, call) => total + call[2], 0)).toBeCloseTo(0);
    expect(on.onDrag).not.toHaveBeenCalled();
  });
  it("al llegar el segundo dedo cancela el arrastre", () => {
    touch("pointerDown", 1, 100);
    touch("pointerMove", 1, 130);
    touch("pointerDown", 2, 200);
    touch("pointerUp", 2, 200);
    touch("pointerUp", 1, 130);
    expect(on.onCancel).toHaveBeenCalledTimes(1);
    expect(on.onDragEnd).not.toHaveBeenCalled();
    expect(on.onTap).not.toHaveBeenCalled();
  });
  it("soltar un dedo no hace saltar la foto", () => {
    touch("pointerDown", 1, 100);
    touch("pointerDown", 2, 200);
    touch("pointerUp", 1, 100);
    touch("pointerMove", 2, 300);
    touch("pointerUp", 2, 300);
    expect(on.onDrag).not.toHaveBeenCalled();
    expect(on.onDragEnd).not.toHaveBeenCalled();
    expect(on.onTap).not.toHaveBeenCalled();
    // Y el siguiente gesto vuelve a ser normal.
    touch("pointerDown", 1, 10);
    touch("pointerMove", 1, 40);
    expect(on.onDrag).toHaveBeenCalledWith(30, 0, { x: 40, y: 100 });
  });
});
