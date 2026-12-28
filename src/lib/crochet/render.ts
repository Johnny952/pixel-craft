import type { Layer } from "./types";

const cache = new Map<string, HTMLImageElement>();

export function getImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  let img = cache.get(src);
  if (!img) {
    img = new Image();
    img.onload = () => onLoad?.();
    img.src = src;
    cache.set(src, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

export const layerSize = (l: Layer) => ({ w: l.naturalW * l.crop.w * l.scale, h: l.naturalH * l.crop.h * l.scale });

export function drawLayer(ctx: CanvasRenderingContext2D, l: Layer, onLoad?: () => void, given?: HTMLImageElement) {
  const img = given ?? getImage(l.src, onLoad);
  if (!img || !l.visible) return;
  const { w, h } = layerSize(l);
  ctx.save();
  ctx.translate(l.x, l.y);
  ctx.rotate((l.rotation * Math.PI) / 180);
  ctx.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
  ctx.globalAlpha = l.opacity;
  ctx.drawImage(img, l.crop.x * l.naturalW, l.crop.y * l.naturalH, l.crop.w * l.naturalW, l.crop.h * l.naturalH, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** Inverse-transform a world point into layer-local coords and test bounds. */
export function hitLayer(l: Layer, x: number, y: number) {
  const { w, h } = layerSize(l);
  const a = (-l.rotation * Math.PI) / 180;
  const dx = x - l.x, dy = y - l.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2;
}

/** Render composition at world size (optionally downscaled) and return pixels. */
export async function rasterize(layers: Layer[], width: number, height: number, maxSide = 1400) {
  const imgs = await Promise.all(layers.map((l) => loadImage(l.src)));
  const k = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas no disponible");
  ctx.scale(k, k);
  layers.forEach((l, i) => drawLayer(ctx, l, undefined, imgs[i]));
  return ctx.getImageData(0, 0, w, h);
}
