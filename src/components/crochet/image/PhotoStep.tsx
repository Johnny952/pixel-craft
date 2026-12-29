import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Grid3x3,
  ImagePlus,
  Maximize,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { Button } from "@/components/ui/button";
import { usePhone } from "@/hooks/use-phone";
import { addImage, keepLayerInside } from "@/lib/crochet/layers";
import { drawLayer, hitLayer, layerSize } from "@/lib/crochet/render";
import { worldSize } from "@/lib/crochet/stitches";
import type { Layer, Project } from "@/lib/crochet/types";
import { readPhotos } from "../read-photos";
import { useGestures, type Point } from "./gestures";

type Edge = "left" | "right" | "top" | "bottom";
type Tab = "frame" | "layers" | "fine";
type View = { zoom: number; ox: number; oy: number };
/** Lo que hace el gesto en curso, contado desde donde empezó para que los topes no lo desvíen. */
type Gesture =
  | { kind: "pan"; view: View; dx: number; dy: number }
  | { kind: "move"; start: Layer; x: number; y: number }
  | { kind: "pinch"; id: string; x: number; y: number; scale: number }
  | { kind: "crop"; edge: Edge; start: Layer; dx: number; dy: number };

const TABS: { id: Tab; label: string }[] = [
  { id: "frame", label: "Encuadre" },
  { id: "layers", label: "Capas" },
  { id: "fine", label: "Ajuste fino" },
];
const EDGES: { id: Edge; label: string; dx: number; dy: number }[] = [
  { id: "left", label: "Borde izquierdo del recorte", dx: -1, dy: 0 },
  { id: "right", label: "Borde derecho del recorte", dx: 1, dy: 0 },
  { id: "top", label: "Borde superior del recorte", dx: 0, dy: -1 },
  { id: "bottom", label: "Borde inferior del recorte", dx: 0, dy: 1 },
];
const FULL_CROP = { x: 0, y: 0, w: 1, h: 1 };
/** El lado más corto que puede quedar de un recorte. */
const MIN_CROP = 0.05;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const radians = (deg: number) => (deg * Math.PI) / 180;
/** La escala con la que una foto recién puesta cabe entera. */
const fitScale = (l: Layer, world: { width: number; height: number }) =>
  Math.min(world.width / l.naturalW, world.height / l.naturalH);

/** Mueve un borde del recorte sin desplazar la parte de la foto que queda. */
function cropEdge(l: Layer, edge: Edge, dx: number, dy: number): Layer {
  const a = radians(l.rotation);
  const fx = l.flipX ? -1 : 1;
  const fy = l.flipY ? -1 : 1;
  // Lo recorrido en la rejilla, pasado a fracciones de la foto original.
  const u = (fx * (dx * Math.cos(a) + dy * Math.sin(a))) / (l.scale * l.naturalW);
  const v = (fy * (dy * Math.cos(a) - dx * Math.sin(a))) / (l.scale * l.naturalH);
  const c = { ...l.crop };
  if (edge === "left") {
    c.x = clamp(c.x + u, 0, Math.max(0, Math.min(0.95, l.crop.x + l.crop.w - MIN_CROP)));
    c.w = l.crop.x + l.crop.w - c.x;
  } else if (edge === "right") c.w = clamp(c.w + u, MIN_CROP, 1 - c.x);
  else if (edge === "top") {
    c.y = clamp(c.y + v, 0, Math.max(0, Math.min(0.95, l.crop.y + l.crop.h - MIN_CROP)));
    c.h = l.crop.y + l.crop.h - c.y;
  } else c.h = clamp(c.h + v, MIN_CROP, 1 - c.y);
  const sx = fx * (c.x + c.w / 2 - l.crop.x - l.crop.w / 2) * l.naturalW * l.scale;
  const sy = fy * (c.y + c.h / 2 - l.crop.y - l.crop.h / 2) * l.naturalH * l.scale;
  return {
    ...l,
    crop: c,
    x: l.x + sx * Math.cos(a) - sy * Math.sin(a),
    y: l.y + sx * Math.sin(a) + sy * Math.cos(a),
  };
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
  onReset,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange(value: number): void;
  onReset(): void;
}) {
  return (
    <div className="photo-slider">
      <div className="photo-slider-head">
        <span>
          {label}{" "}
          <span className="tabular-nums">
            {value}
            {suffix}
          </span>
        </span>
        <button type="button" aria-label={`Restablecer ${label.toLowerCase()}`} onClick={onReset}>
          Restablecer
        </button>
      </div>
      <SliderPrimitive.Root
        className="photo-track"
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v!)}
      >
        <SliderPrimitive.Track className="relative h-1.5 grow rounded-full bg-primary/20">
          <SliderPrimitive.Range className="absolute h-full rounded-full bg-primary" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb className="photo-thumb" aria-label={label} />
      </SliderPrimitive.Root>
    </div>
  );
}

/** Paso «Foto»: elegirla y encuadrarla con los dedos. */
export function PhotoStep({
  project,
  update,
}: {
  project: Project;
  update: (fn: (p: Project) => Project) => void;
}) {
  const phone = usePhone();
  const { layers, settings } = project;
  const world = worldSize(settings);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>({ zoom: 1, ox: 0, oy: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("frame");
  const [showGrid, setShowGrid] = useState(true);
  const [tick, setTick] = useState(0);
  /** El borde del recorte bajo el primer dedo. */
  const edge = useRef<Edge | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const hasPhotos = layers.length > 0;
  const current =
    layers.find((l) => l.id === selected) ??
    [...layers].reverse().find((l) => l.visible) ??
    layers.at(-1) ??
    null;
  // Como `viewRef`: lo que lee el pellizco, al día aunque no haya habido repintado.
  const currentRef = useRef(current);
  currentRef.current = current;

  const fit = () => {
    const el = wrap.current;
    if (!el?.clientWidth || !el.clientHeight) return;
    const zoom = Math.min(el.clientWidth / world.width, el.clientHeight / world.height) * 0.9;
    setView({
      zoom,
      ox: (el.clientWidth - world.width * zoom) / 2,
      oy: (el.clientHeight - world.height * zoom) / 2,
    });
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => {
    fitRef.current();
  }, [world.width, world.height, hasPhotos]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // Al girar el teléfono cambia el hueco: se vuelve a encajar.
    const ro = new ResizeObserver(() => {
      fitRef.current();
      setTick((t) => t + 1);
    });
    ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      const rect = el.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const zoom = clamp(v.zoom * Math.exp(-dy * 0.0015), 0.05, 40);
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const k = zoom / v.zoom;
      setView({ zoom, ox: px - (px - v.ox) * k, oy: py - (py - v.oy) * k });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", onWheel);
    };
  }, [hasPhotos]);

  useEffect(() => {
    const c = canvas.current;
    const el = wrap.current;
    if (!c || !el) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = el.clientWidth * dpr;
    c.height = el.clientHeight * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = cssVar("--canvas");
    ctx.fillRect(0, 0, el.clientWidth, el.clientHeight);
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.zoom, view.zoom);
    ctx.fillStyle = project.compile.background;
    ctx.fillRect(0, 0, world.width, world.height);
    const inside = () => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, world.width, world.height);
      ctx.clip();
      for (const l of layers) drawLayer(ctx, l, () => setTick((t) => t + 1));
      ctx.restore();
    };
    inside();
    // Lo que se sale de la rejilla se ve atenuado.
    for (const l of layers) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      drawLayer(ctx, { ...l, opacity: l.opacity * 0.6 });
      ctx.restore();
    }
    inside();
    if (showGrid) {
      const every = world.cellW * view.zoom < 4 ? 10 : 1;
      ctx.lineWidth = 1 / view.zoom;
      ctx.strokeStyle = cssVar("--grid-line");
      ctx.beginPath();
      for (let col = 0; col <= settings.cols; col += every) {
        ctx.moveTo(col * world.cellW, 0);
        ctx.lineTo(col * world.cellW, world.height);
      }
      for (let row = 0; row <= settings.rows; row += every) {
        ctx.moveTo(0, row * world.cellH);
        ctx.lineTo(world.width, row * world.cellH);
      }
      ctx.stroke();
    }
    ctx.lineWidth = 2 / view.zoom;
    ctx.strokeStyle = cssVar("--border");
    ctx.strokeRect(0, 0, world.width, world.height);
    if (current?.visible) {
      const { w, h } = layerSize(current);
      ctx.save();
      ctx.translate(current.x, current.y);
      ctx.rotate(radians(current.rotation));
      ctx.setLineDash([6 / view.zoom, 4 / view.zoom]);
      ctx.strokeStyle = cssVar("--primary");
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
  });
  // `tick` solo sirve para volver a pintar cuando llega una imagen o cambia el hueco.
  void tick;

  /** Ningún cambio puede dejar la foto fuera de la rejilla. */
  const change = (id: string, next: (l: Layer) => Partial<Layer>) =>
    update((p) => ({
      ...p,
      layers: p.layers.map((l) =>
        l.id === id ? keepLayerInside({ ...l, ...next(l) }, worldSize(p.settings)) : l,
      ),
    }));
  const patch = (p: Partial<Layer>) => current && change(current.id, () => p);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    await readPhotos(Array.from(files), settings, layers.length, (layer) => {
      update((p) => addImage(p, layer));
      setSelected(layer.id);
    });
  };

  const toWorld = (at: Point) => ({
    x: (at.x - viewRef.current.ox) / viewRef.current.zoom,
    y: (at.y - viewRef.current.oy) / viewRef.current.zoom,
  });

  const gestures = useGestures({
    onDrag(dx, dy, at) {
      let g = gesture.current;
      if (!g) {
        if (edge.current && current) {
          g = { kind: "crop", edge: edge.current, start: current, dx: 0, dy: 0 };
        } else {
          const from = toWorld({ x: at.x - dx, y: at.y - dy });
          const hit = [...layers].reverse().find((l) => l.visible && hitLayer(l, from.x, from.y));
          if (hit) setSelected(hit.id);
          g = hit
            ? { kind: "move", start: hit, x: hit.x, y: hit.y }
            : { kind: "pan", view, dx: 0, dy: 0 };
        }
        gesture.current = g;
      }
      if (g.kind === "pan") {
        g.dx += dx;
        g.dy += dy;
        setView({ ...g.view, ox: g.view.ox + g.dx, oy: g.view.oy + g.dy });
      } else if (g.kind === "crop") {
        g.dx += dx / view.zoom;
        g.dy += dy / view.zoom;
        const next = cropEdge(g.start, g.edge, g.dx, g.dy);
        change(g.start.id, () => ({ crop: next.crop, x: next.x, y: next.y }));
      } else if (g.kind === "move") {
        g.x += dx / view.zoom;
        g.y += dy / view.zoom;
        const { x, y } = g;
        change(g.start.id, () => ({ x, y }));
      }
    },
    onDragEnd: () => {
      gesture.current = null;
    },
    onCancel: () => {
      const g = gesture.current;
      gesture.current = null;
      if (g?.kind === "pan") {
        viewRef.current = g.view;
        setView(g.view);
      } else if (g?.kind === "move" || g?.kind === "crop") {
        currentRef.current = g.start;
        const { id, x, y, crop } = g.start;
        // Sin `change`: vuelve tal como estaba, sin que ningún tope lo recoloque.
        update((p) => ({
          ...p,
          layers: p.layers.map((l) => (l.id === id ? { ...l, x, y, crop } : l)),
        }));
      }
    },
    onPinch(factor, at, dx, dy) {
      const photo = currentRef.current;
      if (!photo?.visible) return;
      let g = gesture.current;
      if (g?.kind !== "pinch") {
        g = { kind: "pinch", id: photo.id, x: photo.x, y: photo.y, scale: photo.scale };
        gesture.current = g;
      }
      const scale = clamp(g.scale * factor, 0.01, 10000);
      const k = scale / g.scale;
      // La foto crece alrededor del punto medio de los dedos y lo sigue.
      const before = toWorld({ x: at.x - dx, y: at.y - dy });
      const now = toWorld(at);
      g.x = now.x + (g.x - before.x) * k;
      g.y = now.y + (g.y - before.y) * k;
      g.scale = scale;
      const { x, y } = g;
      change(g.id, () => ({ x, y, scale }));
    },
  });

  const onPointerDown = (e: PointerEvent) => {
    if (e.isPrimary) {
      const handle = (e.target as Element).closest("[data-edge]");
      edge.current = (handle?.getAttribute("data-edge") as Edge | null) ?? null;
      gesture.current = null;
    }
    gestures.onPointerDown(e);
  };

  const move = (dir: 1 | -1) =>
    current &&
    update((p) => {
      const i = p.layers.findIndex((l) => l.id === current.id);
      const a = p.layers[i];
      const b = p.layers[i + dir];
      if (!a || !b) return p;
      const next = p.layers.slice();
      next[i] = b;
      next[i + dir] = a;
      return { ...p, layers: next };
    });

  /** Los cuatro puntos de agarre, separados del centro para que no se tapen en fotos pequeñas. */
  const handle = (l: Layer, dx: number, dy: number) => {
    const { w, h } = layerSize(l);
    const a = radians(l.rotation);
    const lx = dx * (l.flipX ? -1 : 1) * Math.max((w / 2) * view.zoom, 44);
    const ly = dy * (l.flipY ? -1 : 1) * Math.max((h / 2) * view.zoom, 44);
    const x = view.ox + l.x * view.zoom + lx * Math.cos(a) - ly * Math.sin(a);
    const y = view.oy + l.y * view.zoom + lx * Math.sin(a) + ly * Math.cos(a);
    const box = wrap.current;
    return {
      left: clamp(x, 22, Math.max(22, (box?.clientWidth ?? 0) - 22)),
      top: clamp(y, 22, Math.max(22, (box?.clientHeight ?? 0) - 22)),
    };
  };

  const fileInputs = (
    <>
      {[pick, camera].map((ref) => (
        <input
          key={ref === pick ? "pick" : "camera"}
          ref={ref}
          type="file"
          accept="image/*"
          {...(ref === camera ? { capture: "environment" as const } : { multiple: true })}
          hidden
          onChange={(e) => {
            void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      ))}
    </>
  );
  const chooseButtons = (
    <>
      <Button onClick={() => pick.current?.click()}>
        <ImagePlus />
        Elegir foto
      </Button>
      <Button variant="outline" onClick={() => camera.current?.click()}>
        <Camera />
        Usar la cámara
      </Button>
    </>
  );
  const dropping = {
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      void addFiles(e.dataTransfer.files);
    },
  };

  if (!current)
    return (
      <div className="photo-empty" {...dropping}>
        {fileInputs}
        <ImagePlus aria-hidden className="size-12 text-muted-foreground" />
        <p>Elige la foto que quieres tejer, o tómala ahora.</p>
        {chooseButtons}
      </div>
    );

  return (
    <div className={phone ? "photo-step" : "photo-step photo-wide"}>
      {fileInputs}
      <div
        ref={wrap}
        className="photo-surface"
        data-testid="photo-surface"
        {...gestures}
        onPointerDown={onPointerDown}
        {...dropping}
      >
        <canvas ref={canvas} />
        {tab === "frame" &&
          current.visible &&
          EDGES.map((e) => (
            <button
              key={e.id}
              type="button"
              className="photo-handle"
              data-edge={e.id}
              aria-label={e.label}
              style={handle(current, e.dx, e.dy)}
            />
          ))}
      </div>
      <div className="photo-panel">
        <div className="rounds-tabs" role="tablist" aria-label="Qué cambiar">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="photo-pane" role="tabpanel">
          {tab === "frame" && (
            <>
              <div className="photo-row">
                <Button
                  variant="secondary"
                  aria-label="Rotar -90°"
                  onClick={() => patch({ rotation: (current.rotation - 90) % 360 })}
                >
                  <RotateCcw />
                </Button>
                <Button
                  variant="secondary"
                  aria-label="Rotar 90°"
                  onClick={() => patch({ rotation: (current.rotation + 90) % 360 })}
                >
                  <RotateCw />
                </Button>
                <Button
                  variant="secondary"
                  aria-label="Voltear horizontal"
                  onClick={() => patch({ flipX: !current.flipX })}
                >
                  <FlipHorizontal2 />
                </Button>
                <Button
                  variant="secondary"
                  aria-label="Voltear vertical"
                  onClick={() => patch({ flipY: !current.flipY })}
                >
                  <FlipVertical2 />
                </Button>
              </div>
              <div className="photo-grid">
                <Button
                  variant="outline"
                  onClick={() =>
                    patch({
                      x: world.width / 2,
                      y: world.height / 2,
                      scale: Math.max(
                        world.width / (current.naturalW * current.crop.w),
                        world.height / (current.naturalH * current.crop.h),
                      ),
                    })
                  }
                >
                  Rellenar cuadrícula
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    patch({
                      x: world.width / 2,
                      y: world.height / 2,
                      scale: fitScale(current, world),
                      rotation: 0,
                      flipX: false,
                      flipY: false,
                      crop: FULL_CROP,
                    })
                  }
                >
                  Restablecer encuadre
                </Button>
                <Button
                  variant="ghost"
                  aria-pressed={showGrid}
                  onClick={() => setShowGrid((g) => !g)}
                >
                  <Grid3x3 />
                  Guía
                </Button>
                <Button variant="ghost" onClick={fit}>
                  <Maximize />
                  Ajustar vista
                </Button>
              </div>
              <p>Un dedo mueve la foto y dos la agrandan. Arrastra los puntos para recortar.</p>
            </>
          )}
          {tab === "layers" && (
            <>
              <ul>
                {[...layers].reverse().map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      className="photo-layer"
                      aria-pressed={l.id === current.id}
                      onClick={() => setSelected(l.id)}
                    >
                      <img src={l.src} alt="" />
                      <span className="truncate">{l.name}</span>
                    </button>
                    <Button
                      variant="ghost"
                      aria-label={`${l.visible ? "Ocultar" : "Mostrar"} ${l.name}`}
                      onClick={() => {
                        setSelected(l.id);
                        update((p) => ({
                          ...p,
                          layers: p.layers.map((x) =>
                            x.id === l.id ? { ...x, visible: !x.visible } : x,
                          ),
                        }));
                      }}
                    >
                      {l.visible ? <Eye /> : <EyeOff className="text-muted-foreground" />}
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="photo-row">
                <Button variant="secondary" aria-label="Subir capa" onClick={() => move(1)}>
                  <ArrowUp />
                </Button>
                <Button variant="secondary" aria-label="Bajar capa" onClick={() => move(-1)}>
                  <ArrowDown />
                </Button>
                <Button
                  variant="destructive"
                  aria-label="Eliminar capa"
                  onClick={() => {
                    update((p) => ({ ...p, layers: p.layers.filter((l) => l.id !== current.id) }));
                    setSelected(null);
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
              <Slider
                label="Opacidad"
                value={Math.round(current.opacity * 100)}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => patch({ opacity: v / 100 })}
                onReset={() => patch({ opacity: 1 })}
              />
              <div className="photo-grid">{chooseButtons}</div>
            </>
          )}
          {tab === "fine" && (
            <>
              <Slider
                label="Rotación"
                value={Math.round(current.rotation)}
                min={-180}
                max={180}
                suffix="°"
                onChange={(v) => patch({ rotation: v })}
                onReset={() => patch({ rotation: 0 })}
              />
              <Slider
                label="Escala"
                value={Math.round(current.scale * 1000) / 1000}
                min={0.01}
                max={Math.max(4, current.scale * 2)}
                step={0.005}
                onChange={(v) => patch({ scale: v })}
                onReset={() => patch({ scale: fitScale(current, world) })}
              />
              <Slider
                label="Opacidad"
                value={Math.round(current.opacity * 100)}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => patch({ opacity: v / 100 })}
                onReset={() => patch({ opacity: 1 })}
              />
              <Slider
                label="Izquierda"
                value={Math.round(current.crop.x * 100)}
                min={0}
                max={95}
                suffix="%"
                onChange={(v) =>
                  patch({
                    crop: { ...current.crop, x: v / 100, w: Math.min(current.crop.w, 1 - v / 100) },
                  })
                }
                onReset={() => patch({ crop: { ...current.crop, x: 0 } })}
              />
              <Slider
                label="Arriba"
                value={Math.round(current.crop.y * 100)}
                min={0}
                max={95}
                suffix="%"
                onChange={(v) =>
                  patch({
                    crop: { ...current.crop, y: v / 100, h: Math.min(current.crop.h, 1 - v / 100) },
                  })
                }
                onReset={() => patch({ crop: { ...current.crop, y: 0 } })}
              />
              <Slider
                label="Ancho"
                value={Math.round(current.crop.w * 100)}
                min={5}
                max={Math.round((1 - current.crop.x) * 100)}
                suffix="%"
                onChange={(v) => patch({ crop: { ...current.crop, w: v / 100 } })}
                onReset={() => patch({ crop: { ...current.crop, w: 1 - current.crop.x } })}
              />
              <Slider
                label="Alto"
                value={Math.round(current.crop.h * 100)}
                min={5}
                max={Math.round((1 - current.crop.y) * 100)}
                suffix="%"
                onChange={(v) => patch({ crop: { ...current.crop, h: v / 100 } })}
                onReset={() => patch({ crop: { ...current.crop, h: 1 - current.crop.y } })}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
