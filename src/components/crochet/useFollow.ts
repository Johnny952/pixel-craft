import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { ReactZoomPanPinchRef } from "react-zoom-pan-pinch";

export type Box = { x: number; y: number; width: number; height: number };

const TAP = 6; // px que puede moverse el dedo sin que deje de ser un toque
const MARGIN = 12; // px libres alrededor del paso
const TOOLS = 62; // px libres abajo, para que los botones no lo tapen

/**
 * La vista sigue al paso hasta que la persona mueve el dibujo; vuelve a seguirlo con el paso
 * siguiente (otra `key`) o con Centrar. Que la caja cambie sin cambiar el paso no la suelta.
 */
export function useFollow(target: Box | null, key: string | number) {
  const [held, setHeld] = useState<{ key: string | number; view: Box | null } | null>(null);
  // Otro paso: lo soltado se olvida, para que volver atrás tampoco lo recupere.
  if (held && held.key !== key) setHeld(null);
  const following = held?.key !== key;
  const moved = () => setHeld((h) => (h?.key === key ? h : { key, view: target }));
  const center = () => setHeld(null);
  return { following, moved, center, view: following ? target : held!.view };
}

/**
 * Lleva `useFollow` a un `TransformWrapper`. `target` va en px del contenido sin zoom. Conserva
 * la escala de la persona, salvo lo justo para que la caja quepa.
 */
export function useFollowZoom({
  enabled,
  target,
  stepKey,
  surfaceRef,
  minScale,
}: {
  enabled: boolean;
  target: Box | null;
  stepKey: string | number;
  surfaceRef: RefObject<HTMLDivElement | null>;
  minScale: number;
}) {
  const zoom = useRef<ReactZoomPanPinchRef>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  // `wanted` es la escala de la persona y `set` la que se puso, que puede ser menor.
  const scales = useRef<{ wanted: number; set: number } | null>(null);
  const centredAt = useRef<string | null>(null); // tamaño con el que se centró el dibujo entero
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState("");
  const [zooms, setZooms] = useState(0);
  const { following, moved, center, view } = useFollow(enabled ? target : null, stepKey);

  useEffect(() => {
    if (!enabled) return;
    const element = surfaceRef.current!;
    const observer = new ResizeObserver(() =>
      setSize(`${element.clientWidth}x${element.clientHeight}`),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, surfaceRef]);

  const { x, y, width, height } = view ?? {};
  useEffect(() => {
    const controls = zoom.current;
    const wrapper = controls?.instance.wrapperComponent;
    if (!enabled || !ready || !following || !controls || !wrapper) return;
    const now = controls.instance.state.scale;
    // Sin paso no hay qué seguir: el dibujo entero se centra al empezar y al cambiar de tamaño.
    if (x === undefined) {
      if (!scales.current || centredAt.current !== size) controls.centerView(now, 0);
      scales.current ??= { wanted: now, set: now };
      centredAt.current = size;
      return;
    }
    centredAt.current = size;
    const last = scales.current;
    const wanted = last && Math.abs(now - last.set) < 1e-3 ? last.wanted : now;
    const { clientWidth, clientHeight } = wrapper;
    const scale = Math.max(
      minScale,
      Math.min(
        wanted,
        (clientWidth - 2 * MARGIN) / width!,
        (clientHeight - MARGIN - TOOLS) / height!,
      ),
    );
    scales.current = { wanted, set: scale };
    controls.setTransform(
      clientWidth / 2 - (x + width! / 2) * scale,
      (MARGIN + clientHeight - TOOLS) / 2 - (y! + height! / 2) * scale,
      scale,
      0,
    );
  }, [enabled, ready, following, x, y, width, height, size, zooms, minScale]);

  const onInit = useCallback(() => setReady(true), []);

  return {
    lost: enabled && !following && !!target,
    center,
    moved,
    wrapper: enabled
      ? {
          ref: zoom,
          onInit,
          // Centra este gancho: la biblioteca no debe recolocar ni frenar el dibujo.
          centerOnInit: false,
          limitToBounds: false,
          onPanningStart: ({ state }: ReactZoomPanPinchRef) => {
            start.current = { x: state.positionX, y: state.positionY };
          },
          onPanning: ({ state }: ReactZoomPanPinchRef) => {
            const from = start.current; // sin ella es el panel táctil, que no toca
            if (!from || Math.hypot(state.positionX - from.x, state.positionY - from.y) > TAP)
              moved();
          },
          onPanningStop: () => {
            start.current = null;
          },
          // Acercar y Alejar amplían desde el centro de la superficie: hay que volver al paso.
          // Sin animación, porque la suya acaba después del aviso y desharía el centrado.
          zoomAnimation: { disabled: true },
          onZoomStop: () => setZooms((n) => n + 1),
          onPinch: moved,
          onWheel: moved,
        }
      : { centerOnInit: true },
  };
}
