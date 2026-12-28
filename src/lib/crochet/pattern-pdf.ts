import { hexToRgb } from "./color";
import { encodeText, pdfBytes, textWidth, wrapText, type PdfDocument, type PdfPage } from "./pdf-writer";
import { buildLines, colOrigin, colorCounts, lineDirection, rowOrigin, runs } from "./reading";
import { physicalRatio, STITCHES } from "./stitches";
import type { Project } from "./types";

/** One per yarn; without I, O, 0 and 1, which are easy to confuse on paper. */
export const SYMBOLS = [..."ABCDEFGHJKLMNPQRSTUVWXYZ23456789"];

/* ---------- Page geometry, in points (A4) ---------- */
const SHORT = 595, LONG = 842, MARGIN = 36, HEADER = 30, FOOTER = 22, AXIS_X = 22, AXIS_Y = 14;
const MIN_CELL = 8, SPLIT_CELL = 9, MAX_CELL = 24;

export interface Sheet { col: number; row: number; cols: number; rows: number }
export interface ChartLayout { sheets: Sheet[]; cellW: number; cellH: number; width: number; height: number }

/** Equal parts, so the last sheet is not a leftover strip. */
function split(total: number, parts: number) {
  return Array.from({ length: parts }, (_, i) => {
    const from = Math.floor((i * total) / parts);
    return { from, size: Math.floor(((i + 1) * total) / parts) - from };
  });
}

/** Divides the chart into as few sheets as possible with cells large enough to read. */
export function chartSheets(cols: number, rows: number, ratio: number): ChartLayout {
  // Beyond this the short side would be unreadable or the long side would not fit.
  const r = Math.max(0.25, Math.min(4, ratio));
  const kw = r < 1 ? 1 / r : 1, kh = r < 1 ? 1 : r;
  const [best] = [[SHORT, LONG], [LONG, SHORT]].map(([width = SHORT, height = LONG]) => {
    const roomW = width - 2 * (MARGIN + AXIS_X), roomH = height - 2 * (MARGIN + AXIS_Y) - HEADER - FOOTER;
    const fit = (c: number, n: number) => Math.min(roomW / (c * kw), roomH / (n * kh), MAX_CELL);
    const whole = fit(cols, rows) >= MIN_CELL;
    const across = split(cols, whole ? 1 : Math.ceil(cols / Math.floor(roomW / (SPLIT_CELL * kw))));
    const down = split(rows, whole ? 1 : Math.ceil(rows / Math.floor(roomH / (SPLIT_CELL * kh))));
    const cell = fit(Math.max(...across.map((p) => p.size)), Math.max(...down.map((p) => p.size)));
    const sheets = down.flatMap((d) => across.map((a) => ({ col: a.from, row: d.from, cols: a.size, rows: d.size })));
    return { sheets, cellW: cell * kw, cellH: cell * kh, width, height };
  }).sort((a, b) => a.sheets.length - b.sheets.length || b.cellW - a.cellW);
  if (!best) throw new Error("No hay formato de página");
  return best;
}

/* ---------- Drawing ---------- */
const n = (v: number) => String(Math.round(v * 100) / 100);
const INK = "#1f1f1f", MUTED = "#666666";
const color = (hex: string) => hexToRgb(hex).map((v) => n(v / 255)).join(" ");
const fill = (hex: string) => `${color(hex)} rg`;
const stroke = (hex: string, width: number) => `${color(hex)} RG ${width} w`;
const inkOn = (hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "#000000" : "#ffffff";
};
function text(value: string, x: number, y: number, size: number, bold = false, ink = INK) {
  return `${fill(ink)} BT /F${bold ? 2 : 1} ${n(size)} Tf ${n(x)} ${n(y)} Td (${encodeText(value)}) Tj ET`;
}
const centered = (value: string, x: number, y: number, size: number, ink?: string) => text(value, x - textWidth(value, size) / 2, y, size, false, ink);

function shorten(value: string, size: number, max: number) {
  if (textWidth(value, size) <= max) return value;
  const chars = [...value];
  while (chars.length && textWidth(`${chars.join("")}…`, size) > max) chars.pop();
  return `${chars.join("")}…`;
}
/** A name in one line, or the fallback if the font can draw none of it. */
const drawable = (name: string, fallback: string) => (encodeText(name).trim() ? name.trim().replace(/\s+/g, " ") : fallback);
const stitches = (count: number) => `${count.toLocaleString("es")} ${count === 1 ? "punto" : "puntos"}`;

/** Pages filled from top to bottom. */
class Flow {
  readonly pages: { width: number; height: number; ops: string[] }[] = [];
  y = 0;
  constructor() { this.next(); }
  next() { this.pages.push({ width: SHORT, height: LONG, ops: [] }); this.y = LONG - MARGIN; }
  /** Moves down by a height, on a new page if it does not fit, and returns the bottom. */
  take(height: number) {
    if (this.y - height < MARGIN + FOOTER) this.next();
    return (this.y -= height);
  }
  draw(...ops: string[]) { this.pages.at(-1)?.ops.push(...ops); }
  paragraph(value: string, size: number, { bold = false, indent = 0, ink = INK } = {}) {
    // The widths are those of the regular font; bold runs up to a tenth wider.
    const lines = wrapText(value, size, (SHORT - 2 * MARGIN - indent) / (bold ? 1.1 : 1));
    lines.forEach((line, i) => { const y = this.take(size * 1.35); this.draw(text(line, MARGIN + (i ? indent : 0), y, size, bold, ink)); });
  }
}

const DIRECTIONS: Record<string, string> = {
  "←": "hacia la izquierda", "→": "hacia la derecha", "↑": "hacia arriba", "↓": "hacia abajo",
  "↖": "hacia arriba a la izquierda", "↗": "hacia arriba a la derecha", "↙": "hacia abajo a la izquierda", "↘": "hacia abajo a la derecha",
};

/** Cover with the yarns, the chart in one or more sheets, and the written lines. */
export function patternDocument(project: Project): PdfDocument {
  const { pattern, palette, progress } = project;
  if (!pattern) throw new Error("El proyecto no tiene patrón");
  const { cols, rows, cells } = pattern;
  const settings = { ...project.settings, ...pattern.madeFor, cols, rows };
  const ratio = physicalRatio(settings), layout = chartSheets(cols, rows, ratio);
  const title = drawable(project.name, "Patrón de crochet");
  const yarnAt = (i: number) => { const c = cells[i] ?? -1; return palette[c] ? c : -1; };
  const symbolOf = (c: number) => SYMBOLS[c] ?? "?";
  const nameOf = (c: number) => drawable(palette[c]?.name ?? "", `Hilo ${c + 1}`);
  const fromBottom = rowOrigin(settings.start) === "b", fromRight = colOrigin(settings.start) === "r";
  const rowNumber = (r: number) => (fromBottom ? rows - r : r + 1);
  const colNumber = (c: number) => (fromRight ? cols - c : c + 1);
  const counts = colorCounts(pattern, palette.length);
  const used = counts.flatMap((count, c) => (count ? [c] : []));
  const total = counts.reduce((a, b) => a + b, 0), empty = cells.length - total;
  const byColumn = progress.mode === "col", diagonal = !byColumn && settings.reading === "diagonal";
  const [unit, plural] = byColumn ? ["Columna", "columnas"] : diagonal ? ["Diagonal", "diagonales"] : ["Fila", "filas"];

  /* Cover */
  const cover = new Flow();
  cover.paragraph(title, 22, { bold: true });
  cover.take(4);
  cover.paragraph(`${STITCHES.find((s) => s.id === settings.stitch)?.label ?? "Crochet"} · ${cols} × ${rows} (columnas × filas) · ${stitches(total)}`, 11, { ink: MUTED });
  const scale = Math.min((SHORT - 2 * MARGIN) / cols, 270 / (rows * ratio));
  const w = cols * scale, h = rows * ratio * scale, left = (SHORT - w) / 2, bottom = cover.take(h + 14);
  cover.draw(`q ${n(w)} 0 0 ${n(h)} ${n(left)} ${n(bottom)} cm /Im0 Do Q`, `${stroke(MUTED, 0.5)} ${n(left)} ${n(bottom)} ${n(w)} ${n(h)} re S`);
  if (layout.sheets.length > 1) layout.sheets.forEach((s, i) => {
    const x = left + s.col * scale, sh = s.rows * ratio * scale, y = bottom + h - s.row * ratio * scale - sh, sw = s.cols * scale;
    const size = Math.max(4, Math.min(11, sw / 2.5, sh / 2)), label = String(i + 1), pad = textWidth(label, size) / 2 + 2;
    cover.draw(`${stroke(INK, 0.6)} ${n(x)} ${n(y)} ${n(sw)} ${n(sh)} re S`,
      `${fill("#ffffff")} ${n(x + sw / 2 - pad)} ${n(y + sh / 2 - size / 2 - 1)} ${n(pad * 2)} ${n(size + 2)} re f`,
      centered(label, x + sw / 2, y + sh / 2 - size * 0.36, size));
  });
  cover.take(12);
  cover.paragraph("Cómo leerlo", 13, { bold: true });
  cover.take(2);
  const alternates = settings.reading === "zigzag" || settings.reading === "diagonal";
  cover.paragraph(`Se teje por ${plural}. La fila 1 está ${fromBottom ? "abajo" : "arriba"} y la columna 1 a la ${fromRight ? "derecha" : "izquierda"}. ${alternates ? "El sentido cambia de una a la siguiente." : "Todas van en el mismo sentido."}${diagonal ? " La diagonal 1 es la esquina donde se cruzan la fila 1 y la columna 1." : ""}`, 10);
  cover.paragraph(`Cada letra o número del gráfico es un hilo${empty ? "; las casillas en blanco van vacías" : ""}. Las líneas gruesas marcan cada 10.${layout.sheets.length > 1 ? " Los números de la imagen indican en qué hoja del gráfico está cada parte." : ""}`, 10);
  cover.take(10);
  cover.paragraph("Hilos", 13, { bold: true });
  const half = (SHORT - 2 * MARGIN) / 2;
  [...used, ...(empty ? [-1] : [])].forEach((c, i) => {
    if (i % 2 === 0) cover.take(20);
    const x = MARGIN + (i % 2) * half, y = cover.y, hex = palette[c]?.hex ?? "#ffffff", count = c < 0 ? empty : counts[c] ?? 0;
    const amount = `${stitches(count)}${c < 0 ? "" : ` · ${(count / total * 100).toLocaleString("es", { maximumFractionDigits: 1 })} %`}`;
    const amountX = x + half - 14 - textWidth(amount, 9);
    cover.draw(`${fill(hex)} ${stroke(MUTED, 0.5)} ${n(x)} ${n(y - 4)} 15 15 re B`);
    if (c >= 0) cover.draw(centered(symbolOf(c), x + 7.5, y, 10, inkOn(hex)));
    cover.draw(text(shorten(c < 0 ? "Vacío" : nameOf(c), 10, amountX - x - 30), x + 22, y, 10), text(amount, amountX, y, 9, false, MUTED));
  });

  /* Chart */
  const { cellW, cellH, width, height, sheets } = layout;
  const chart = sheets.map((s, i) => {
    const gw = s.cols * cellW, gh = s.rows * cellH, x0 = (width - gw) / 2, top = height - MARGIN - HEADER - AXIS_Y, y0 = top - gh;
    const xAt = (c: number) => x0 + (c - s.col) * cellW, yAt = (r: number) => top - (r - s.row + 1) * cellH;
    const span = (a: number, b: number) => (a === b ? `${a}` : `${Math.min(a, b)} a ${Math.max(a, b)}`);
    const heading = sheets.length > 1
      ? `Gráfico · hoja ${i + 1} de ${sheets.length} · columnas ${span(colNumber(s.col), colNumber(s.col + s.cols - 1))}, filas ${span(rowNumber(s.row), rowNumber(s.row + s.rows - 1))}`
      : "Gráfico";
    const ops = [text(heading, MARGIN, height - MARGIN - 12, 12, true)];
    const areas = new Map<number, string[]>(), marks = new Map<string, string[]>(), size = Math.min(cellW, cellH) * 0.62;
    const add = <K,>(map: Map<K, string[]>, key: K, op: string) => { const list = map.get(key); if (list) list.push(op); else map.set(key, [op]); };
    for (let r = s.row; r < s.row + s.rows; r++) for (let c = s.col; c < s.col + s.cols;) {
      const yarn = yarnAt(r * cols + c), from = c;
      while (c < s.col + s.cols && yarnAt(r * cols + c) === yarn) c++;
      if (yarn < 0) continue;
      const symbol = symbolOf(yarn), dx = (cellW - textWidth(symbol, size)) / 2, y = n(yAt(r) + cellH / 2 - size * 0.36);
      add(areas, yarn, `${n(xAt(from))} ${n(yAt(r))} ${n((c - from) * cellW)} ${n(cellH)} re`);
      for (let k = from; k < c; k++) add(marks, inkOn(palette[yarn]?.hex ?? ""), `1 0 0 1 ${n(xAt(k) + dx)} ${y} Tm (${symbol}) Tj`);
    }
    for (const [yarn, rects] of areas) ops.push(fill(palette[yarn]?.hex ?? ""), ...rects, "f");
    // Heavy lines follow the row and column numbers, so they also match between sheets.
    const lines = { thin: [stroke("#8a8a8a", 0.35)], heavy: [stroke(INK, 1)] };
    for (let c = s.col; c <= s.col + s.cols; c++) {
      const edge = c === 0 || c === cols || (fromRight ? cols - c : c) % 10 === 0;
      lines[edge ? "heavy" : "thin"].push(`${n(xAt(c))} ${n(y0)} m ${n(xAt(c))} ${n(top)} l`);
    }
    for (let r = s.row; r <= s.row + s.rows; r++) {
      const edge = r === 0 || r === rows || (fromBottom ? rows - r : r) % 10 === 0, y = n(top - (r - s.row) * cellH);
      lines[edge ? "heavy" : "thin"].push(`${n(x0)} ${y} m ${n(x0 + gw)} ${y} l`);
    }
    ops.push(...lines.thin, "S", ...lines.heavy, "S");
    for (const [ink, list] of marks) ops.push(`${fill(ink)} BT /F1 ${n(size)} Tf`, ...list, "ET");
    for (let r = s.row; r < s.row + s.rows; r++) {
      const label = String(rowNumber(r)), y = yAt(r) + cellH / 2 - 2.5;
      ops.push(text(label, x0 - 4 - textWidth(label, 7), y, 7), text(label, x0 + gw + 4, y, 7));
    }
    for (let c = s.col; c < s.col + s.cols; c++) {
      const number = colNumber(c);
      if (number !== 1 && number % 5) continue;
      ops.push(centered(String(number), xAt(c) + cellW / 2, top + 4, 7), centered(String(number), xAt(c) + cellW / 2, y0 - 9, 7));
    }
    return { width, height, ops };
  });

  /* Written lines */
  const written = new Flow();
  written.paragraph(`${unit === "Fila" ? "Filas" : unit === "Columna" ? "Columnas" : "Diagonales"} por escrito`, 13, { bold: true });
  written.take(2);
  written.paragraph(used.map((c) => `${symbolOf(c)} = ${nameOf(c)}`).join(", "), 9, { ink: MUTED });
  written.take(8);
  buildLines(settings, progress.mode).lines.forEach((line, i) => {
    const way = DIRECTIONS[lineDirection(line, cols)];
    const steps = runs(cells, line).map((r) => `${r.count} ${palette[r.color] ? symbolOf(r.color) : "vacío"}`).join(", ");
    written.paragraph(`${unit} ${i + 1}${way ? `, ${way}` : ""}: ${steps}`, 10, { indent: 14 });
    written.take(3);
  });

  const all = [...cover.pages, ...chart, ...written.pages];
  const pages = all.map((page, i): PdfPage => {
    const label = `Página ${i + 1} de ${all.length}`, x = page.width - MARGIN - textWidth(label, 8);
    page.ops.push(text(shorten(title, 8, x - MARGIN - 20), MARGIN, MARGIN - 8, 8, false, MUTED), text(label, x, MARGIN - 8, 8, false, MUTED));
    return { width: page.width, height: page.height, content: page.ops.join("\n") };
  });
  const colors = [...palette.map((p) => p.hex), "#ffffff"];
  return { title, pages, images: [{ width: cols, height: rows, colors, pixels: cells.map((_, i) => { const c = yarnAt(i); return c < 0 ? palette.length : c; }) }] };
}

export async function patternPdf(project: Project): Promise<Blob> {
  return new Blob([await pdfBytes(patternDocument(project))], { type: "application/pdf" });
}

export function pdfFileName(name: string) {
  return `${name.normalize("NFC").replace(/[^\p{L}\p{N}-]+/gu, "_").replace(/^_+|_+$/g, "") || "patron"}.pdf`;
}
