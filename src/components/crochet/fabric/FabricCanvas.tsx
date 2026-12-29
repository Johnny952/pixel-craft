import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { LocateFixed, Minus, Plus, Scan } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ExpandedRound } from "@/lib/crochet/fabric/expand";
import { finishedSize, layoutFabric, stitchAt } from "@/lib/crochet/fabric/layout";
import { roundAtoms, type Step } from "@/lib/crochet/fabric/steps";
import type { Fabric } from "@/lib/crochet/fabric/types";
import type { Warning } from "@/lib/crochet/fabric/warnings";
import { useFollowZoom, type Box } from "../useFollow";
import { canvasScale, paintFabric, paintMarks } from "./paint";

export type Selection = { round: number; position: number };

const MAX_ZOOM = 16;
const TAP = 6; // px que puede moverse el dedo sin que deje de ser un toque
const MARGIN = 12; // px libres alrededor del tejido al verlo entero
const TOOLS = 62; // px libres abajo, para que los botones no lo tapen
const SETTLE = 120; // ms sin mover el zoom antes de repintar con más detalle

const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Avisa cuando cambia la clase del documento, que es donde se elige el tema. */
function onThemeChange(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/** El tema vigente. Los colores de la interfaz se leen al pintar: si cambia, hay que repintar. */
const useTheme = () =>
  useSyncExternalStore(
    onThemeChange,
    () => document.documentElement.className,
    () => "",
  );

/** Ajusta el canvas a su resolución; asignarla también lo borra. */
function sized(canvas: HTMLCanvasElement, width: number, height: number) {
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  return canvas.getContext("2d");
}

export function FabricCanvas({
  fabric,
  expanded,
  warnings,
  selection = null,
  onSelect,
  step,
  follow = false,
}: {
  fabric: Fabric;
  expanded: ExpandedRound[];
  warnings: Warning[][];
  selection?: Selection | null;
  onSelect?: (s: Selection | null) => void;
  /** `null`: terminado. `undefined`: no se está tejiendo. */
  step?: Step | null;
  /** El dibujo se mueve para tener a la vista los puntos de `step`. */
  follow?: boolean;
}) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const marksRef = useRef<HTMLCanvasElement>(null);
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);
  const press = useRef<{ x: number; y: number } | null>(null);
  const [surface, setSurface] = useState({ width: 600, height: 600 });
  const [detail, setDetail] = useState(1);
  const theme = useTheme();

  // El avance vive dentro del tejido, que cambia de objeto en cada paso. Lo dibujado solo
  // depende de estos campos: `expanded` y `warnings` salen de ellos.
  const { shape, foundation, stitchHeight, color, rounds } = fabric;
  const design = useMemo(
    () => ({ fabric, expanded, warnings, layout: layoutFabric(fabric, expanded) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shape, foundation, stitchHeight, color, rounds],
  );
  const { layout } = design;

  useLayoutEffect(() => {
    const element = surfaceRef.current!;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width > 0 && height > 0) setSurface({ width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => () => clearTimeout(settling.current), []);

  const cssWidth = Math.max(
    1,
    Math.min(
      surface.width - 2 * MARGIN,
      ((surface.height - MARGIN - TOOLS) * layout.width) / layout.height,
    ),
  );
  const cssHeight = (cssWidth * layout.height) / layout.width;
  const scale = canvasScale(layout, cssWidth, window.devicePixelRatio || 1, detail);

  // La caja de los puntos del paso, en px del contenido sin zoom.
  let target: Box | null = null;
  if (follow && step) {
    const wanted = new Set(step.positions);
    const unit = cssWidth / layout.width;
    const points = layout.boxes
      .filter((b) => b.round === step.round && wanted.has(b.position))
      .flatMap((b) =>
        [b.foot, b.head].flatMap(([x, y]) => [
          [x - b.width / 2, y - b.width / 2] as const,
          [x + b.width / 2, y + b.width / 2] as const,
        ]),
      );
    if (points.length) {
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const [left, top] = [Math.min(...xs), Math.min(...ys)];
      target = {
        x: (surface.width - cssWidth) / 2 + left * unit,
        y: MARGIN + (surface.height - MARGIN - TOOLS - cssHeight) / 2 + top * unit,
        width: (Math.max(...xs) - left) * unit,
        height: (Math.max(...ys) - top) * unit,
      };
    }
  }
  const camera = useFollowZoom({
    enabled: follow,
    target,
    stepKey: step ? `${step.round}:${step.from}` : "",
    surfaceRef,
    minScale: 1,
  });

  useEffect(() => {
    const { fabric, warnings, layout } = design;
    const ctx = sized(baseRef.current!, layout.width * scale, layout.height * scale);
    if (ctx) paintFabric(ctx, fabric, layout, warnings, scale);
  }, [design, scale]);

  useEffect(() => {
    const { fabric, expanded, layout } = design;
    const ctx = sized(marksRef.current!, layout.width * scale, layout.height * scale);
    if (!ctx) return;
    const pick = (round: number, positions: number[]) => {
      const wanted = new Set(positions);
      return layout.boxes.filter((b) => b.round === round && wanted.has(b.position));
    };
    const done = (s: Step) =>
      roundAtoms(fabric, expanded, s.round)
        .slice(0, s.from)
        .flatMap((atom) => atom.positions);
    paintMarks(
      ctx,
      fabric,
      layout,
      {
        selected: selection ? pick(selection.round, [selection.position]) : [],
        current: step ? pick(step.round, step.positions) : [],
        working: step ? { round: step.round, done: pick(step.round, done(step)) } : null,
      },
      { veil: token("--canvas"), current: token("--primary"), selected: token("--ring") },
      scale,
    );
  }, [design, scale, selection, step, theme]);

  // Un toque elige; arrastrar o pellizcar solo mueve la vista.
  const moved = (e: PointerEvent) =>
    press.current !== null &&
    Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > TAP;
  const cancel = () => {
    press.current = null;
  };
  const release = (e: PointerEvent) => {
    const tapped = press.current !== null && !moved(e);
    cancel();
    if (!tapped || !onSelect) return;
    const rect = baseRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * layout.width;
    const y = ((e.clientY - rect.top) / rect.height) * layout.height;
    // El zoom cancela el `mousedown`, y con él el cambio de foco: sin esto, lo escrito a medias
    // en un campo no recibiría su `blur` y se perdería al cambiar de vuelta.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    onSelect(stitchAt(layout, x, y));
  };

  // El detalle va por potencias de dos, para no repintar en cada paso de la rueda.
  const settle = (zoom: number) => {
    clearTimeout(settling.current);
    settling.current = setTimeout(
      () => setDetail(2 ** Math.max(0, Math.ceil(Math.log2(zoom) - 0.01))),
      SETTLE,
    );
  };

  const size = finishedSize(fabric, expanded);
  const [one, many] = shape === "circle" ? ["vuelta", "vueltas"] : ["fila", "filas"];
  const count = `${rounds.length} ${rounds.length === 1 ? one : many}`;
  const box = { width: cssWidth, height: cssHeight };
  return (
    <div className="pattern-surface" style={{ padding: 0 }} ref={surfaceRef}>
      <TransformWrapper
        initialScale={1}
        minScale={1}
        maxScale={MAX_ZOOM}
        {...camera.wrapper}
        wheel={{ step: 0.07 }}
        doubleClick={{ disabled: true }}
        // Sin inercia: el dibujo se queda donde lo deja el dedo.
        panning={{ velocityDisabled: true }}
        onTransform={(_, state) => settle(state.scale)}
      >
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            <div className="view-tools">
              <Button
                variant="secondary"
                size="icon"
                title="Alejar"
                aria-label="Alejar"
                onClick={() => zoomOut()}
              >
                <Minus />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                title="Acercar"
                aria-label="Acercar"
                onClick={() => zoomIn()}
              >
                <Plus />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                title="Ver todo"
                aria-label="Ver todo"
                onClick={() => {
                  camera.moved();
                  resetTransform(follow ? 0 : undefined);
                }}
              >
                <Scan />
              </Button>
              <span className="view-label">{size}</span>
            </div>
            {camera.lost && (
              <Button
                variant="secondary"
                size="icon"
                className="absolute right-2 top-2 z-[5] size-11"
                title="Centrar"
                aria-label="Centrar"
                onClick={camera.center}
              >
                <LocateFixed />
              </Button>
            )}
            <TransformComponent wrapperClass="pattern-transform">
              {/* Tan grande como la superficie: así el tejido queda centrado aunque cambie. */}
              <div
                className="grid place-items-center"
                style={{ ...surface, padding: `${MARGIN}px ${MARGIN}px ${TOOLS}px` }}
              >
                <div className="relative" style={box}>
                  <canvas
                    ref={baseRef}
                    role="img"
                    aria-label={`${fabric.name}: ${count}, ${size}`}
                    style={box}
                    onPointerDown={(e) => {
                      press.current = e.isPrimary ? { x: e.clientX, y: e.clientY } : null;
                    }}
                    onPointerMove={(e) => {
                      if (moved(e)) cancel();
                    }}
                    onPointerCancel={cancel}
                    onPointerUp={release}
                  />
                  <canvas
                    ref={marksRef}
                    aria-hidden
                    className="pointer-events-none absolute inset-0"
                    style={box}
                  />
                </div>
              </div>
            </TransformComponent>
          </>
        )}
      </TransformWrapper>
    </div>
  );
}
