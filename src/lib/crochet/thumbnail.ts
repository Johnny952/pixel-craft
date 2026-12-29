import { expand } from "./fabric/expand";
import { layoutFabric } from "./fabric/layout";
import type { Fabric } from "./fabric/types";
import { physicalRatio } from "./stitches";
import type { Project } from "./types";

const SIDE = 96;

/** A tiny PNG of something `width` × `height`; undefined if this browser has no canvas. */
function drawing(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, scale: number) => void,
): string | undefined {
  try {
    const scale = SIDE / Math.max(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    paint(ctx, scale);
    return canvas.toDataURL("image/png");
  } catch {
    return undefined; // a drawing is never worth losing a save
  }
}

/** The compiled pattern in its yarns, with the shape of its stitches. Empty cells stay clear. */
export function projectThumb(p: Project): string | undefined {
  const { pattern, palette } = p;
  if (!pattern) return undefined;
  const { cols, rows, cells } = pattern;
  const ratio = physicalRatio({ ...p.settings, ...pattern.madeFor });
  return drawing(cols, rows * ratio, (ctx, scale) => {
    // Whole pixels, so that no gap shows between stitches.
    const x = (col: number) => Math.round(col * scale);
    const y = (row: number) => Math.round(row * ratio * scale);
    cells.forEach((cell, i) => {
      const yarn = palette[cell];
      if (!yarn) return;
      const col = i % cols,
        row = Math.floor(i / cols);
      ctx.fillStyle = yarn.hex;
      ctx.fillRect(x(col), y(row), x(col + 1) - x(col), y(row + 1) - y(row));
    });
  });
}

/** One line per stitch, from where it is worked to its top, in the yarn of the work. */
export function fabricThumb(f: Fabric): string | undefined {
  const layout = layoutFabric(f, expand(f));
  return drawing(layout.width, layout.height, (ctx, scale) => {
    ctx.scale(scale, scale);
    ctx.strokeStyle = f.color;
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(0.5, 1 / scale); // never thinner than a pixel
    ctx.beginPath();
    for (const { foot, head } of layout.boxes) {
      ctx.moveTo(...foot);
      ctx.lineTo(...head);
    }
    ctx.stroke();
  });
}

/**
 * Keeps the drawing of each work while what it was made from stays the same, so that knitting on
 * does not draw it again. `previous` is what the work already shows, kept if it cannot be drawn.
 */
export function createDrawings() {
  const made = new Map<string, { from: unknown[]; thumb: string }>();
  return {
    of(id: string, from: unknown[], draw: () => string | undefined, previous?: string) {
      const last = made.get(id);
      if (last && from.every((value, i) => value === last.from[i])) return last.thumb;
      const thumb = draw();
      if (thumb) made.set(id, { from, thumb });
      return thumb ?? previous;
    },
    forget: (id: string) => made.delete(id),
  };
}
