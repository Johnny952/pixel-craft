import { chartInfo, inkOn, symbolOf } from "@/lib/crochet/chart";
import { patternImage, type PatternImage } from "@/lib/crochet/pattern-image";
import type { Project } from "@/lib/crochet/types";

// Fixed colours, the same as in the PDF: the image does not follow the theme of the app.
const PAPER = "#ffffff", INK = "#1f1f1f", MUTED = "#666666", LINE = "#8a8a8a";

export function drawPattern(ctx: CanvasRenderingContext2D, project: Project, image: PatternImage) {
  const { cols, rows, yarnAt } = chartInfo(project), { xs, ys, unit, axis, margin, width, height } = image;
  const hexOf = (yarn: number) => project.palette[yarn]?.hex ?? PAPER;
  const rect = (color: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const font = (size: number, bold = false) => { ctx.font = `${bold ? "bold " : ""}${size}px system-ui, sans-serif`; };
  const text = (value: string, x: number, y: number, color: string, align: CanvasTextAlign = "left") => {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(value, x, y);
  };
  const shorten = (value: string, max: number) => {
    if (ctx.measureText(value).width <= max) return value;
    const chars = [...value];
    while (chars.length && ctx.measureText(`${chars.join("")}…`).width > max) chars.pop();
    return `${chars.join("")}…`;
  };
  ctx.textBaseline = "middle";
  rect(PAPER, 0, 0, width, height);

  font(unit * 1.7, true);
  text(shorten(image.title, width - 2 * margin), margin, margin + unit, INK);
  font(unit * 0.95);
  text(image.subtitle, margin, margin + unit * 2.8, MUTED);

  /* Stitches, joining neighbours of the same yarn */
  const x = (c: number) => xs[c] ?? 0, y = (r: number) => ys[r] ?? 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols;) {
    const yarn = yarnAt(r * cols + c), from = c;
    while (c < cols && yarnAt(r * cols + c) === yarn) c++;
    if (yarn >= 0) rect(hexOf(yarn), x(from), y(r), x(c) - x(from), y(r + 1) - y(r));
  }

  /* Grid */
  const vertical = (c: number, w: number, color: string) => rect(color, x(c) - Math.floor(w / 2), y(0), w, y(rows) - y(0));
  const horizontal = (r: number, w: number, color: string) => rect(color, x(0), y(r) - Math.floor(w / 2), x(cols) - x(0), w);
  if (image.thinLines) {
    for (let c = 0; c <= cols; c++) vertical(c, 1, LINE);
    for (let r = 0; r <= rows; r++) horizontal(r, 1, LINE);
  }
  for (const c of image.heavyCols) vertical(c, image.heavyWidth, INK);
  for (const r of image.heavyRows) horizontal(r, image.heavyWidth, INK);

  if (image.symbols) {
    font(image.symbolSize);
    const inks = project.palette.map((p) => inkOn(p.hex));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const yarn = yarnAt(r * cols + c);
      if (yarn >= 0) text(symbolOf(yarn), (x(c) + x(c + 1)) / 2, (y(r) + y(r + 1)) / 2, inks[yarn] ?? INK, "center");
    }
  }

  font(axis);
  for (const label of image.rowLabels) {
    text(label.text, x(0) - axis * 0.5, label.at, INK, "right");
    text(label.text, x(cols) + axis * 0.5, label.at, INK);
  }
  for (const label of image.colLabels) {
    text(label.text, label.at, y(0) - axis * 0.8, INK, "center");
    text(label.text, label.at, y(rows) + axis * 0.9, INK, "center");
  }
  if (image.note) {
    font(unit * 0.85);
    text(image.note, margin, y(rows) + axis * 1.7 + unit * 1.1, MUTED);
  }

  /* Yarns */
  const swatch = Math.round(unit * 1.4);
  ctx.strokeStyle = MUTED;
  ctx.lineWidth = 1;
  for (const item of image.legend) {
    const middle = item.y + swatch / 2;
    rect(hexOf(item.yarn), item.x, item.y, swatch, swatch);
    ctx.strokeRect(item.x + 0.5, item.y + 0.5, swatch - 1, swatch - 1);
    font(unit * 0.9);
    if (item.yarn >= 0) text(symbolOf(item.yarn), item.x + swatch / 2, middle, inkOn(hexOf(item.yarn)), "center");
    font(unit * 0.8);
    const amount = ctx.measureText(item.amount).width;
    text(item.amount, item.x + image.legendWidth, middle, MUTED, "right");
    font(unit * 0.9);
    text(shorten(item.name, image.legendWidth - swatch - amount - unit * 1.2), item.x + swatch + unit * 0.6, middle, INK);
  }
}

export async function patternPng(project: Project): Promise<Blob> {
  const image = patternImage(project), canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Este navegador no puede dibujar la imagen");
  drawPattern(ctx, project, image);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  // Phones keep little memory for canvases: give it back right away.
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Este navegador no puede crear la imagen");
  return blob;
}
