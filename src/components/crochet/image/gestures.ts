import { useRef, type PointerEvent } from "react";

export type Point = { x: number; y: number };

export type GestureHandlers = {
  /** Un dedo: lo recorrido desde el aviso anterior y dónde está ahora. */
  onDrag?(dx: number, dy: number, at: Point): void;
  onDragEnd?(): void;
  /** El arrastre se abandona: llegó otro dedo o el navegador se quedó con el toque. */
  onCancel?(): void;
  /** Dos dedos: factor y desplazamiento desde el aviso anterior, con el punto medio de ahora. */
  onPinch(scale: number, at: Point, dx: number, dy: number): void;
  onTap?(at: Point): void;
};

/** Lo que puede temblar un dedo sin que sea un arrastre. */
const SLOP = 4;

/** Arrastrar, pellizcar y tocar con punteros; los puntos se miden desde la esquina del elemento. */
export function useGestures(handlers: GestureHandlers) {
  const state = useRef({
    fingers: new Map<number, Point>(),
    /** El primer dedo mientras solo hay uno: dónde bajó y hasta dónde se ha avisado. */
    single: null as { start: Point; last: Point; dragging: boolean } | null,
  });

  const at = (e: PointerEvent): Point => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const pair = () => {
    const [a, b] = [...state.current.fingers.values()] as [Point, Point];
    return {
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      apart: Math.hypot(a.x - b.x, a.y - b.y),
    };
  };

  const onPointerDown = (e: PointerEvent) => {
    const s = state.current;
    // Un primer dedo nuevo descarta los que se hayan quedado sin soltar.
    if (e.isPrimary) s.fingers.clear();
    else if (s.fingers.size !== 1) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const point = at(e);
    s.fingers.set(e.pointerId, point);
    if (s.fingers.size === 1) {
      s.single = { start: point, last: point, dragging: false };
    } else if (s.single) {
      s.single = null;
      handlers.onCancel?.();
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const s = state.current;
    if (!s.fingers.has(e.pointerId)) return;
    const point = at(e);
    if (s.fingers.size === 2) {
      const before = pair();
      s.fingers.set(e.pointerId, point);
      const now = pair();
      handlers.onPinch(
        before.apart ? now.apart / before.apart : 1,
        now.middle,
        now.middle.x - before.middle.x,
        now.middle.y - before.middle.y,
      );
      return;
    }
    s.fingers.set(e.pointerId, point);
    const one = s.single;
    // Sin `single` es el dedo que queda de un pellizco: no mueve nada.
    if (!one) return;
    if (!one.dragging && Math.hypot(point.x - one.start.x, point.y - one.start.y) <= SLOP) return;
    one.dragging = true;
    handlers.onDrag?.(point.x - one.last.x, point.y - one.last.y, point);
    one.last = point;
  };

  const release = (e: PointerEvent, cancelled: boolean) => {
    const s = state.current;
    if (!s.fingers.delete(e.pointerId)) return;
    const one = s.single;
    s.single = null;
    if (!one) return;
    if (cancelled) handlers.onCancel?.();
    else if (one.dragging) handlers.onDragEnd?.();
    else handlers.onTap?.(at(e));
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: PointerEvent) => release(e, false),
    onPointerCancel: (e: PointerEvent) => release(e, true),
  };
}
