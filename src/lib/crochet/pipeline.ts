/** Pure image-processing pipeline (runs inside a Web Worker). */
import type { CompileOptions } from "./types";
import { nearestIndex, type RGB } from "./color";

export interface Img { w: number; h: number; data: Float32Array } // RGBA 0..255

export function fromRGBA(w: number, h: number, src: Uint8ClampedArray): Img {
  return { w, h, data: Float32Array.from(src) };
}

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

export function adjust(img: Img, o: Pick<CompileOptions, "brightness" | "contrast" | "saturation">) {
  const d = img.data;
  const b = o.brightness * 2.55;
  const c = (259 * (o.contrast * 2.55 + 255)) / (255 * (259 - o.contrast * 2.55));
  const s = 1 + o.saturation / 100;
  for (let i = 0; i < d.length; i += 4) {
    let r = (d[i] ?? 0) + b, g = (d[i + 1] ?? 0) + b, bl = (d[i + 2] ?? 0) + b;
    r = c * (r - 128) + 128; g = c * (g - 128) + 128; bl = c * (bl - 128) + 128;
    const l = 0.299 * r + 0.587 * g + 0.114 * bl;
    d[i] = clamp(l + (r - l) * s); d[i + 1] = clamp(l + (g - l) * s); d[i + 2] = clamp(l + (bl - l) * s);
  }
}

function boxBlur3(img: Img): Float32Array {
  const { w, h, data } = img;
  const out = new Float32Array(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        sum += (data[(yy * w + xx) * 4 + ch] ?? 0); n++;
      }
      out[(y * w + x) * 4 + ch] = sum / n;
    }
    out[(y * w + x) * 4 + 3] = (data[(y * w + x) * 4 + 3] ?? 0);
  }
  return out;
}

export function unsharp(img: Img, amount: number) {
  if (amount <= 0) return;
  const blur = boxBlur3(img), d = img.data, k = amount / 100;
  for (let i = 0; i < d.length; i += 4)
    for (let ch = 0; ch < 3; ch++) d[i + ch] = clamp((d[i + ch] ?? 0) + k * ((d[i + ch] ?? 0) - (blur[i + ch] ?? 0)));
}

export function bilateral(img: Img, strength: number) {
  if (strength <= 0) return;
  const { w, h, data } = img;
  const r = 2, sigS = 2, sigR = 8 + strength * 6;
  const out = new Float32Array(data);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i0 = (y * w + x) * 4;
    let sr = 0, sg = 0, sb = 0, ws = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = (yy * w + xx) * 4;
      const dr = (data[j] ?? 0) - (data[i0] ?? 0), dg = (data[j + 1] ?? 0) - (data[i0 + 1] ?? 0), db = (data[j + 2] ?? 0) - (data[i0 + 2] ?? 0);
      const wt = Math.exp(-(dx * dx + dy * dy) / (2 * sigS * sigS) - (dr * dr + dg * dg + db * db) / (2 * sigR * sigR));
      sr += (data[j] ?? 0) * wt; sg += (data[j + 1] ?? 0) * wt; sb += (data[j + 2] ?? 0) * wt; ws += wt;
    }
    out[i0] = sr / ws; out[i0 + 1] = sg / ws; out[i0 + 2] = sb / ws;
  }
  img.data = out;
}

export function posterize(img: Img, levels: number) {
  if (levels < 2) return;
  const step = 255 / (levels - 1), d = img.data;
  for (let i = 0; i < d.length; i += 4)
    for (let ch = 0; ch < 3; ch++) d[i + ch] = Math.round((d[i + ch] ?? 0) / step) * step;
}

/* ---------- Resampling ---------- */
type Kernel = { support: number; fn: (x: number) => number };
const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const KERNELS: Record<"bilinear" | "lanczos" | "area", Kernel> = {
  bilinear: { support: 1, fn: (x) => Math.max(0, 1 - Math.abs(x)) },
  lanczos: { support: 3, fn: (x) => (Math.abs(x) < 3 ? sinc(x) * sinc(x / 3) : 0) },
  area: { support: 0.5, fn: (x) => (Math.abs(x) <= 0.5 ? 1 : 0) },
};

function resample1D(src: Float32Array, sw: number, sh: number, dw: number, k: Kernel, horizontal: boolean): Float32Array {
  // horizontal: resize width sw->dw, keep rows sh. vertical handled by transposed indexing.
  const len = horizontal ? sw : sh, other = horizontal ? sh : sw;
  const out = new Float32Array((horizontal ? dw * sh : sw * dw) * 4);
  const scale = len / dw, fscale = Math.max(1, scale), support = k.support * fscale;
  for (let o = 0; o < dw; o++) {
    const center = (o + 0.5) * scale;
    const lo = Math.max(0, Math.floor(center - support)), hi = Math.min(len - 1, Math.ceil(center + support));
    const weights: number[] = [];
    let wsum = 0;
    for (let s = lo; s <= hi; s++) { const wt = k.fn((s + 0.5 - center) / fscale); weights.push(wt); wsum += wt; }
    if (wsum === 0) wsum = 1;
    for (let p = 0; p < other; p++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let s = lo; s <= hi; s++) {
        const wt = (weights[s - lo] ?? 0) / wsum;
        const idx = horizontal ? (p * sw + s) * 4 : (s * sw + p) * 4;
        r += (src[idx] ?? 0) * wt; g += (src[idx + 1] ?? 0) * wt; b += (src[idx + 2] ?? 0) * wt; a += (src[idx + 3] ?? 0) * wt;
      }
      const oi = horizontal ? (p * dw + o) * 4 : (o * sw + p) * 4;
      out[oi] = clamp(r); out[oi + 1] = clamp(g); out[oi + 2] = clamp(b); out[oi + 3] = clamp(a);
    }
  }
  return out;
}

export function resample(img: Img, dw: number, dh: number, method: CompileOptions["resample"]): Img {
  if (method === "nearest") {
    const out = new Float32Array(dw * dh * 4);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      const sx = Math.min(img.w - 1, Math.floor(((x + 0.5) * img.w) / dw));
      const sy = Math.min(img.h - 1, Math.floor(((y + 0.5) * img.h) / dh));
      out.set(img.data.subarray((sy * img.w + sx) * 4, (sy * img.w + sx) * 4 + 4), (y * dw + x) * 4);
    }
    return { w: dw, h: dh, data: out };
  }
  const k = KERNELS[method];
  const hpass = resample1D(img.data, img.w, img.h, dw, k, true);
  const vpass = resample1D(hpass, dw, img.h, dh, k, false);
  return { w: dw, h: dh, data: vpass };
}

/* ---------- Quantization ---------- */
function samplePixels(img: Img, max = 20000): RGB[] {
  const px: RGB[] = [];
  const n = img.w * img.h, step = Math.max(1, Math.floor(n / max));
  for (let i = 0; i < n; i += step) {
    const j = i * 4;
    if ((img.data[j + 3] ?? 0) < 128) continue;
    px.push([(img.data[j] ?? 0), (img.data[j + 1] ?? 0), (img.data[j + 2] ?? 0)]);
  }
  return px;
}

export function medianCut(pixels: RGB[], n: number): RGB[] {
  if (!pixels.length) return [[255, 255, 255]];
  let boxes: RGB[][] = [pixels];
  while (boxes.length < n) {
    let bi = -1, bestRange = -1, bestCh = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        let mn = 255, mx = 0;
        for (const p of b) { const v = p[ch] ?? 0; if (v < mn) mn = v; if (v > mx) mx = v; }
        if (mx - mn > bestRange) { bestRange = mx - mn; bi = i; bestCh = ch; }
      }
    });
    if (bi < 0 || bestRange <= 0) break;
    const box = (boxes[bi] ?? []).sort((a, b) => (a[bestCh] ?? 0) - (b[bestCh] ?? 0));
    const mid = box.length >> 1;
    boxes.splice(bi, 1, box.slice(0, mid), box.slice(mid));
  }
  return boxes.map((b) => {
    const s: RGB = [0, 0, 0];
    for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; }
    return [s[0] / b.length, s[1] / b.length, s[2] / b.length] as RGB;
  });
}

export function kmeans(pixels: RGB[], n: number, iters = 12): RGB[] {
  let centers = medianCut(pixels, n);
  for (let it = 0; it < iters; it++) {
    const sums = centers.map((): [number, number, number, number] => [0, 0, 0, 0]);
    for (const p of pixels) {
      const k = nearestIndex(p, centers);
      const sum = sums[k]; if (!sum) continue; sum[0] += p[0]; sum[1] += p[1]; sum[2] += p[2]; sum[3]++;
    }
    centers = sums.map((s, i) => (s[3] ? ([s[0] / s[3], s[1] / s[3], s[2] / s[3]] as RGB) : centers[i] ?? [255, 255, 255]));
  }
  return centers;
}

export function buildPalette(img: Img, n: number, q: CompileOptions["quantizer"]): RGB[] {
  const px = samplePixels(img);
  const pal = q === "kmeans" ? kmeans(px, n) : medianCut(px, n);
  // A color covering much of the image can fill several groups; each color is one yarn.
  const unique = new Map(pal.map((c) => c.map(Math.round) as RGB).map((c) => [c.join(), c]));
  return [...unique.values()];
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Map image to palette indices, with optional dithering. Transparent pixels -> background (index of nearest to bg). */
export function mapToPalette(img: Img, pal: RGB[], dither: CompileOptions["dither"], strength: number, bg: RGB): number[] {
  const { w, h } = img;
  const d = new Float32Array(img.data);
  // composite alpha onto background
  for (let i = 0; i < d.length; i += 4) {
    const a = (d[i + 3] ?? 0) / 255;
    for (let ch = 0; ch < 3; ch++) d[i + ch] = (d[i + ch] ?? 0) * a + (bg[ch] ?? 0) * (1 - a);
  }
  const out = new Array<number>(w * h);
  const s = strength / 100;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    let c: RGB = [(d[i] ?? 0), (d[i + 1] ?? 0), (d[i + 2] ?? 0)];
    if (dither === "ordered" && s > 0) {
      const t = ((BAYER4[(y % 4) * 4 + (x % 4)] ?? 0) / 16 - 0.5) * 64 * s;
      c = [clamp(c[0] + t), clamp(c[1] + t), clamp(c[2] + t)];
    }
    const k = nearestIndex(c, pal);
    out[y * w + x] = k;
    if (dither === "fs" && s > 0) {
      const err = [c[0] - (pal[k]?.[0] ?? 0), c[1] - (pal[k]?.[1] ?? 0), c[2] - (pal[k]?.[2] ?? 0)].map((e) => e * s);
      const push = (xx: number, yy: number, f: number) => {
        if (xx < 0 || xx >= w || yy >= h) return;
        const j = (yy * w + xx) * 4;
        d[j] = (d[j] ?? 0) + (err[0] ?? 0) * f; d[j + 1] = (d[j + 1] ?? 0) + (err[1] ?? 0) * f; d[j + 2] = (d[j + 2] ?? 0) + (err[2] ?? 0) * f;
      };
      push(x + 1, y, 7 / 16); push(x - 1, y + 1, 3 / 16); push(x, y + 1, 5 / 16); push(x + 1, y + 1, 1 / 16);
    }
  }
  return out;
}

export interface CompileRequest { w: number; h: number; rgba: Uint8ClampedArray; cols: number; rows: number; opts: CompileOptions; palette: RGB[] }
export interface CompileResult { cells: number[]; palette: RGB[] }

/** Whether these options take a new palette from the photo, instead of the threads there are. */
export const buildsPalette = (opts: CompileOptions, threads: number) => opts.autoPalette || threads === 0;

export function runPipeline(req: CompileRequest, bg: RGB): CompileResult {
  const { opts } = req;
  let img = fromRGBA(req.w, req.h, req.rgba);
  // Before the background is laid under the photo, so the chosen background keeps its exact color.
  adjust(img, opts);
  for(let i=0;i<img.data.length;i+=4){const a=(img.data[i+3]??0)/255;for(let c=0;c<3;c++) img.data[i+c]=(img.data[i+c]??0)*a+(bg[c]??0)*(1-a);img.data[i+3]=255;}
  bilateral(img, opts.smoothing);
  unsharp(img, opts.sharpen);
  posterize(img, opts.posterize);
  img = resample(img, req.cols, req.rows, opts.resample);
  const palette = buildsPalette(opts, req.palette.length) ? buildPalette(img, opts.colors, opts.quantizer) : req.palette;
  const cells = mapToPalette(img, palette, opts.dither, opts.ditherStrength, bg);
  return { cells, palette };
}
