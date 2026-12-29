// Ayudas de prueba: lo que jsdom no trae y el lienzo del tejido necesita.
import { vi } from "vitest";
import { fakeContext } from "./fake-context";

export function stubCanvas() {
  const contexts = new Map<HTMLCanvasElement, ReturnType<typeof fakeContext>>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  // jsdom no trae PointerEvent y sin él se pierden las coordenadas.
  vi.stubGlobal(
    "PointerEvent",
    class extends MouseEvent {
      isPrimary: boolean;
      pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.isPrimary = init.isPrimary ?? true;
        this.pointerId = init.pointerId ?? 1;
      }
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    if (!contexts.has(this)) contexts.set(this, fakeContext());
    return contexts.get(this)!.ctx as never;
  });
  return contexts;
}
