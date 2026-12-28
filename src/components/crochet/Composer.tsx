import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, FlipHorizontal2, FlipVertical2, Grid3x3, ImagePlus, Maximize, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Layer, Settings } from "@/lib/crochet/types";
import { worldSize } from "@/lib/crochet/stitches";
import { drawLayer, hitLayer, layerSize, loadImage } from "@/lib/crochet/render";
import { uid } from "@/lib/crochet/defaults";
import { layerProblem } from "@/lib/crochet/layers";
import { MAX_LAYERS, MAX_NAME } from "@/lib/crochet/project-schema";
import { Section, SliderRow } from "./ui";

interface View { zoom: number; ox: number; oy: number }

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function Composer({ settings, layers, background, onLayers }: {
  settings: Settings; layers: Layer[]; background: string; onLayers: (fn: (l: Layer[]) => Layer[]) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>({ zoom: 1, ox: 0, oy: 0 });
  const viewRef = useRef(view); viewRef.current = view;
  const [selected, setSelected] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [tick, setTick] = useState(0);
  const drag = useRef<{ kind: "move" | "pan"; sx: number; sy: number; ox: number; oy: number; id?: string; lx?: number; ly?: number } | null>(null);
  const world = worldSize(settings);
  const sel = layers.find((l) => l.id === selected) ?? null;

  const fit = useCallback(() => {
    const el = wrap.current; if (!el) return;
    const z = Math.min(el.clientWidth / world.width, el.clientHeight / world.height) * 0.9;
    setView({ zoom: z, ox: (el.clientWidth - world.width * z) / 2, oy: (el.clientHeight - world.height * z) / 2 });
  }, [world.width, world.height]);
  useEffect(() => { fit(); }, [fit]);

  // draw
  useEffect(() => {
    const c = canvas.current, el = wrap.current; if (!c || !el) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = el.clientWidth * dpr; c.height = el.clientHeight * dpr;
    c.style.width = `${el.clientWidth}px`; c.style.height = `${el.clientHeight}px`;
    const ctx = c.getContext("2d"); if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = cssVar("--canvas"); ctx.fillRect(0, 0, el.clientWidth, el.clientHeight);
    ctx.translate(view.ox, view.oy); ctx.scale(view.zoom, view.zoom);
    ctx.fillStyle = background; ctx.fillRect(0, 0, world.width, world.height);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, world.width, world.height); ctx.clip();
    for (const l of layers) drawLayer(ctx, l, () => setTick((t) => t + 1));
    ctx.restore();
    // outside dim for overflow
    for (const l of layers) { ctx.save(); ctx.globalAlpha = 0.25; drawLayer(ctx, { ...l, opacity: l.opacity * 0.6 }); ctx.restore(); }
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, world.width, world.height); ctx.clip();
    for (const l of layers) drawLayer(ctx, l);
    ctx.restore();
    if (showGrid) {
      const every = world.cellW * view.zoom < 4 ? 10 : 1;
      ctx.lineWidth = 1 / view.zoom;
      ctx.strokeStyle = cssVar("--grid-line");
      ctx.beginPath();
      for (let c2 = 0; c2 <= settings.cols; c2 += every) { ctx.moveTo(c2 * world.cellW, 0); ctx.lineTo(c2 * world.cellW, world.height); }
      for (let r = 0; r <= settings.rows; r += every) { ctx.moveTo(0, r * world.cellH); ctx.lineTo(world.width, r * world.cellH); }
      ctx.stroke();
    }
    ctx.lineWidth = 2 / view.zoom; ctx.strokeStyle = cssVar("--border"); ctx.strokeRect(0, 0, world.width, world.height);
    if (sel) {
      const { w, h } = layerSize(sel);
      ctx.save(); ctx.translate(sel.x, sel.y); ctx.rotate((sel.rotation * Math.PI) / 180);
      ctx.setLineDash([6 / view.zoom, 4 / view.zoom]); ctx.strokeStyle = cssVar("--primary"); ctx.lineWidth = 2 / view.zoom;
      ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.restore();
    }
  }, [view, layers, sel, showGrid, tick, world, settings.cols, settings.rows, background]);

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setTick((t) => t + 1)); ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current, rect = el.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const next = Math.max(0.05, Math.min(40, v.zoom * Math.exp(-dy * 0.0015)));
      const px = e.clientX - rect.left, py = e.clientY - rect.top, k = next / v.zoom;
      setView({ zoom: next, ox: px - (px - v.ox) * k, oy: py - (py - v.oy) * k });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => { ro.disconnect(); el.removeEventListener("wheel", onWheel); };
  }, []);

  const toWorld = (e: React.PointerEvent) => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r) return {x:0, y:0};
    return { x: (e.clientX - r.left - view.ox) / view.zoom, y: (e.clientY - r.top - view.oy) / view.zoom };
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = toWorld(e);
    const hit = e.button === 0 ? [...layers].reverse().find((l) => l.visible && hitLayer(l, p.x, p.y)) : undefined;
    if (hit) {
      setSelected(hit.id);
      drag.current = { kind: "move", sx: p.x, sy: p.y, ox: 0, oy: 0, id: hit.id, lx: hit.x, ly: hit.y };
    } else {
      if (e.button === 0) setSelected(null);
      drag.current = { kind: "pan", sx: e.clientX, sy: e.clientY, ox: view.ox, oy: view.oy };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    if (d.kind === "pan") setView((v) => ({ ...v, ox: d.ox + e.clientX - d.sx, oy: d.oy + e.clientY - d.sy }));
    else { const p = toWorld(e); onLayers((ls) => ls.map((l) => (l.id === d.id ? { ...l, x: (d.lx ?? 0) + p.x - d.sx, y: (d.ly ?? 0) + p.y - d.sy } : l))); }
  };

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    // The prop does not change while this loop runs, so added layers are counted here.
    let count = layers.length;
    for (const f of Array.from(files)) {
      try {
        const src = await readFile(f);
        const img = await loadImage(src);
        const scale = Math.min(world.width / img.naturalWidth, world.height / img.naturalHeight);
        const layer: Layer = {
          id: uid(), name: f.name.slice(0, MAX_NAME), src, naturalW: img.naturalWidth, naturalH: img.naturalHeight,
          x: world.width / 2, y: world.height / 2, scale, rotation: 0, flipX: false, flipY: false, opacity: 1,
          crop: { x: 0, y: 0, w: 1, h: 1 }, visible: true,
        };
        const problem = layerProblem(layer, count);
        if (problem) { toast.error(`${f.name}: ${problem}`); continue; }
        onLayers((ls) => (ls.length >= MAX_LAYERS ? ls : [...ls, layer]));
        setSelected(layer.id);
        count++;
      } catch {
        toast.error(`${f.name}: no se pudo leer la imagen.`);
      }
    }
  };

  const patch = (p: Partial<Layer>) => sel && onLayers((ls) => ls.map((l) => (l.id === sel.id ? { ...l, ...p } : l)));
  const move = (dir: 1 | -1) => sel && onLayers((ls) => {
    const i = ls.findIndex((l) => l.id === sel.id), j = i + dir;
    if (j < 0 || j >= ls.length) return ls;
    const a = ls[i], b = ls[j]; if (!a || !b) return ls; const n = ls.slice(); n[i] = b; n[j] = a; return n;
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="panel relative overflow-hidden">
        <div className="absolute left-3 top-3 z-10 flex gap-2">
          <Button size="sm" onClick={() => fileInput.current?.click()}><ImagePlus className="h-4 w-4" />Subir imágenes</Button>
          <Button size="sm" variant="secondary" onClick={() => setShowGrid((g) => !g)} aria-pressed={showGrid}><Grid3x3 className="h-4 w-4" />Guía</Button>
          <Button size="sm" variant="secondary" onClick={fit}><Maximize className="h-4 w-4" />Ajustar</Button>
        </div>
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <div ref={wrap} className="h-[68vh] min-h-[420px] cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
          <canvas ref={canvas} />
        </div>
        {layers.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="rounded-lg bg-card/90 px-4 py-3 text-sm text-muted-foreground">Arrastra imágenes aquí o usa “Subir imágenes”</p>
          </div>
        )}
        <p className="absolute bottom-2 right-3 text-xs text-muted-foreground">Rueda: zoom · Arrastrar fondo: mover vista</p>
      </div>

      <div className="space-y-4">
        <Section title="Capas">
          {layers.length === 0 && <p className="text-sm text-muted-foreground">Sin capas todavía.</p>}
          <ul className="space-y-1">
            {[...layers].reverse().map((l) => (
              <li key={l.id}>
                <div className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${l.id === selected ? "bg-secondary" : "hover:bg-muted"}`}>
                  <Button variant="ghost" className="flex min-w-0 flex-1 items-center gap-2 px-0 text-left" onClick={() => setSelected(l.id)}>
                    <img src={l.src} alt="" className="h-8 w-8 rounded object-cover" />
                    <span className="truncate">{l.name}</span>
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Visibilidad" onClick={() => onLayers((ls) => ls.map((x) => (x.id === l.id ? { ...x, visible: !x.visible } : x)))}>
                    {l.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Section>
        {sel && (
          <Section title="Transformar">
            <div className="flex flex-wrap gap-1.5">
              <Button size="icon" variant="secondary" aria-label="Rotar -90°" onClick={() => patch({ rotation: (sel.rotation - 90) % 360 })}><RotateCcw className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Rotar 90°" onClick={() => patch({ rotation: (sel.rotation + 90) % 360 })}><RotateCw className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Voltear horizontal" onClick={() => patch({ flipX: !sel.flipX })}><FlipHorizontal2 className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Voltear vertical" onClick={() => patch({ flipY: !sel.flipY })}><FlipVertical2 className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Subir capa" onClick={() => move(1)}><ArrowUp className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Bajar capa" onClick={() => move(-1)}><ArrowDown className="h-4 w-4" /></Button>
              <Button size="icon" variant="destructive" aria-label="Eliminar capa" onClick={() => { onLayers((ls) => ls.filter((l) => l.id !== sel.id)); setSelected(null); }}><Trash2 className="h-4 w-4" /></Button>
            </div>
            <SliderRow label="Rotación" value={Math.round(sel.rotation)} min={-180} max={180} onChange={(v) => patch({ rotation: v })} suffix="°" />
            <SliderRow label="Escala" value={Math.round(sel.scale * 1000) / 1000} min={0.01} max={Math.max(4, sel.scale * 2)} step={0.005} onChange={(v) => patch({ scale: v })} />
            <SliderRow label="Opacidad" value={Math.round(sel.opacity * 100)} min={0} max={100} onChange={(v) => patch({ opacity: v / 100 })} suffix="%" />
            <Button size="sm" variant="outline" className="w-full" onClick={() => patch({ x: world.width / 2, y: world.height / 2, scale: Math.max(world.width / (sel.naturalW * sel.crop.w), world.height / (sel.naturalH * sel.crop.h)) })}>Rellenar cuadrícula</Button>
            <div className="space-y-3 border-t pt-3">
              <span className="label-xs">Recorte</span>
              <SliderRow label="Izquierda" value={Math.round(sel.crop.x * 100)} min={0} max={95} onChange={(v) => { const x = v / 100; patch({ crop: { ...sel.crop, x, w: Math.min(sel.crop.w, 1 - x) } }); }} suffix="%" />
              <SliderRow label="Arriba" value={Math.round(sel.crop.y * 100)} min={0} max={95} onChange={(v) => { const y = v / 100; patch({ crop: { ...sel.crop, y, h: Math.min(sel.crop.h, 1 - y) } }); }} suffix="%" />
              <SliderRow label="Ancho" value={Math.round(sel.crop.w * 100)} min={5} max={Math.round((1 - sel.crop.x) * 100)} onChange={(v) => patch({ crop: { ...sel.crop, w: v / 100 } })} suffix="%" />
              <SliderRow label="Alto" value={Math.round(sel.crop.h * 100)} min={5} max={Math.round((1 - sel.crop.y) * 100)} onChange={(v) => patch({ crop: { ...sel.crop, h: v / 100 } })} suffix="%" />
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}
