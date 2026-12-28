import { hexToRgb, type RGB } from "@/lib/crochet/color";
import { STITCHES } from "@/lib/crochet/fabric/catalogue";
import {
  isRound,
  toPlace,
  toPoint,
  type Layout,
  type StitchBox,
} from "@/lib/crochet/fabric/layout";
import { ZONE_NEIGHBOURS } from "@/lib/crochet/fabric/limits";
import type { Fabric, StitchId } from "@/lib/crochet/fabric/types";
import type { Warning } from "@/lib/crochet/fabric/warnings";

/**
 * Qué hebras forman un punto. `lean` es el lugar de la cabeza del poste y `bow`, cuánto se
 * abomba: ambos en partes del ancho del punto, desde su centro.
 */
export type StitchParts = {
  posts: { lean: number; bow: number; wraps: number }[];
  loops: number;
  closed: boolean; // las cabezas se juntan bajo la trenza
};

const post = (lean: number, wraps: number, bow = 0) => ({ lean, bow, wraps });
const parts = (posts: StitchParts["posts"], loops = 0, closed = false): StitchParts => ({
  posts,
  loops,
  closed,
});
const LEGS = [post(-0.3, 0), post(0.28, 0)]; // el bajo no lleva lazada: se ven sus dos patas

export const PARTS: Record<StitchId, StitchParts> = {
  cadena: parts([]),
  raso: parts([]),
  bajo: parts(LEGS),
  medio: parts([post(0, 1)]),
  alto: parts([post(0, 1)]),
  doble: parts([post(0, 2)]),
  v: parts([post(-0.33, 1), post(0.33, 1)]),
  abanico: parts([-0.4, -0.2, 0.4, 0.2, 0].map((lean) => post(lean, 1))),
  picot: parts(LEGS, 3),
  puff: parts([], 5, true),
  pina: parts(
    [-0.32, 0.32, -0.16, 0.16, 0].map((lean) => post(lean, 1, lean * 1.1)),
    0,
    true,
  ),
};

const MAX_SIDE = 4096; // más grande, algunos navegadores dejan el canvas en blanco
const YARN = 0.3; // grosor de la hebra, en puntos bajos
const TWIST_FROM = 4; // px de hebra desde los que se distingue su torsión

/** Píxeles por punto bajo. */
export function canvasScale(l: Layout, cssWidth: number, dpr: number, zoom: number): number {
  const wanted = (cssWidth / l.width) * dpr * zoom;
  return Math.min(wanted, (MAX_SIDE - 1) / Math.max(l.width, l.height));
}

type Point = [number, number];
/** Una hebra: del primer punto al último, curvada hacia los del medio (uno o dos). */
type Strand = {
  path: [Point, Point, Point] | [Point, Point, Point, Point];
  width: number;
  back?: boolean;
};

const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i]! - v) * t) as RGB;
const css = (c: RGB, alpha = 1) => `rgba(${c.map(Math.round).join(",")},${alpha})`;

function tonesOf(color: string) {
  const yarn = hexToRgb(color);
  const light = (0.3 * yarn[0] + 0.59 * yarn[1] + 0.11 * yarn[2]) / 255;
  // En un hilo casi negro no se verían ni el contorno ni las hebras: se aclara un poco.
  const body = mix(yarn, [255, 255, 255], Math.max(0, 0.22 - light) * 0.8);
  const dark = mix(body, [22, 14, 10], 0.62);
  return {
    outline: css(dark),
    body: css(body),
    back: css(mix(body, dark, 0.3)),
    shine: css(mix(body, [255, 255, 255], 0.14 + 0.28 * light)),
    twist: css(dark, 0.42),
    shadow: css(mix(dark, [0, 0, 0], 0.6), 0.1),
  };
}
type Tones = ReturnType<typeof tonesOf>;

function trace(ctx: CanvasRenderingContext2D, { path }: Strand) {
  const [a, b, c, d] = path;
  ctx.moveTo(a[0], a[1]);
  if (d) ctx.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]);
  else ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]);
}

/** Punto de la curva y su dirección, para marcar la torsión. */
function along({ path }: Strand, t: number): [Point, Point] {
  const step = (points: Point[]): Point[] =>
    points
      .slice(1)
      .map((p, i) => [
        points[i]![0] + (p[0] - points[i]![0]) * t,
        points[i]![1] + (p[1] - points[i]![1]) * t,
      ]);
  let points: Point[] = [...path];
  while (points.length > 2) points = step(points);
  const [a, b] = points as [Point, Point];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy) || 1;
  return [step(points)[0]!, [dx / length, dy / length]];
}

function paintStrand(ctx: CanvasRenderingContext2D, s: Strand, tones: Tones, scale: number) {
  const layer = (style: string, width: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.beginPath();
  trace(ctx, s);
  layer(tones.shadow, s.width * 1.6);
  layer(tones.outline, s.width * 1.3);
  layer(s.back ? tones.back : tones.body, s.width);
  if (!s.back) layer(tones.shine, s.width * 0.42);
  if (s.width * scale <= TWIST_FROM) return;

  const { path } = s;
  let length = 0;
  for (let i = 1; i < path.length; i++)
    length += Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]);
  const marks = Math.max(1, Math.round(length / (s.width * 0.42)));
  const half = s.width * 0.44;
  ctx.beginPath();
  for (let i = 0; i < marks; i++) {
    const [[x, y], [dx, dy]] = along(s, (i + 0.5) / marks);
    // De orilla a orilla, inclinada como la torsión del hilo.
    const [mx, my] = [-dy * half + dx * half * 0.7, dx * half + dy * half * 0.7];
    ctx.moveTo(x - mx, y - my);
    ctx.lineTo(x + mx, y + my);
  }
  layer(tones.twist, s.width * 0.09);
}

/** Las hebras de un punto, de atrás hacia adelante; las de la trenza van aparte, encima. */
function strandsOf(
  l: Layout,
  box: StitchBox,
  stitch: StitchId,
): { body: Strand[]; braid: Strand[] } {
  const { posts, loops, closed } = PARTS[stitch];
  const { outer, inner } = l.bands[box.round]!;
  const round = isRound(l);
  const unit = round ? 1 / outer : 1; // lo que avanza `along` por punto bajo en la orilla
  const at = (a: number, away: number) => toPoint(l, a, away);
  const head = toPlace(l, box.head[0], box.head[1]).along;
  let foot = toPlace(l, box.foot[0], box.foot[1]).along;
  // El camino corto, aunque cruce el inicio de la vuelta.
  if (round) foot += 2 * Math.PI * Math.round((head - foot) / (2 * Math.PI));
  // En una vuelta apretada las hebras se angostan para que se distingan.
  const squeeze = Math.min(1.1, Math.max(0.55, box.width / STITCHES[stitch].width));
  const yarn = YARN * squeeze;
  const wide = box.width * unit;
  const h = outer - inner;
  const top = outer - 0.1;

  const body: Strand[] = [];
  const front: Strand[] = [];
  for (const { lean, bow, wraps } of posts) {
    const end = head + lean * wide * (closed ? 0.8 : 1);
    const turn = foot + (end - foot) * 0.32 + bow * wide * 1.5;
    const path: [Point, Point, Point] = [at(foot, inner), at(turn, inner + h * 0.62), at(end, top)];
    if (posts.length === 1) {
      // La otra hebra del poste asoma por detrás.
      const aside = 0.36 * yarn;
      const shifted = path.map((p, i) => {
        const place = [foot, turn, end][i]!;
        const away = [inner, inner + h * 0.62, top][i]!;
        return at(place - aside / Math.max(away, 0.6) ** (round ? 1 : 0), away);
      }) as typeof path;
      body.push({ path: shifted, width: yarn * 0.85, back: true });
    }
    const strand: Strand = { path, width: yarn * (closed ? 1.15 : posts.length > 2 ? 0.8 : 1) };
    body.push(strand);
    for (let k = 1; k <= wraps; k++) {
      const [[x, y], [dx, dy]] = along(strand, 0.12 + (k * 0.76) / (wraps + 1));
      const reach = strand.width * 0.58;
      const [mx, my] = [-dy * reach + dx * reach * 0.7, dx * reach + dy * reach * 0.7];
      const wrap: Strand = {
        path: [
          [x - mx, y - my],
          [x, y],
          [x + mx, y + my],
        ],
        width: strand.width * 0.72,
      };
      front.push(wrap);
    }
  }
  // Las lazadas cruzan por encima de todos los postes.
  body.push(...front);

  if (closed) {
    for (let k = 0; k < loops; k++) {
      // De las orillas al centro, para que el del medio quede delante.
      const side = (k % 2 ? 1 : -1) * (1 - Math.floor(k / 2) / ((loops - 1) / 2));
      const lean = side * wide * 0.3;
      body.push({
        path: [
          at(foot, inner),
          at(foot + lean * 1.5, inner + h * 0.45),
          at(head + lean * 1.75, inner + h * 0.75),
          at(head + lean * 0.55, top),
        ],
        width: yarn * 1.05,
      });
    }
  }

  const braid: Strand[] = [];
  const links = STITCHES[stitch].leaves.length;
  const link = wide / links;
  const over = 0.1 * unit;
  for (let k = 0; k < links; k++) {
    const start = head - wide / 2 + k * link - over;
    const end = start + link + 2 * over;
    const lens = (bulge: number, tip: number): Strand => ({
      path: [
        at(start, outer + tip),
        at(start + (end - start) * 0.3, outer + bulge),
        at(start + (end - start) * 0.7, outer + bulge),
        at(end, outer - tip * 0.4),
      ],
      width: YARN * 0.8,
    });
    braid.push(lens(-0.17, -0.05), lens(0.19, 0.05));
  }
  if (!closed) {
    // Los pétalos del picot salen de la trenza hacia afuera.
    for (let k = 0; k < loops; k++) {
      const turn = ((k === 2 ? 1 : k === 1 ? 2 : 0) - 1) * 0.95;
      const petal = (side: number, out: number) =>
        at(
          head + (Math.sin(turn) * out + Math.cos(turn) * side) * unit,
          outer + 0.14 + Math.cos(turn) * out - Math.sin(turn) * side,
        );
      braid.push({
        path: [petal(0, 0), petal(-0.46, 0.8), petal(0.46, 0.8), petal(0, 0)],
        width: YARN * 0.72,
      });
    }
  }
  return { body, braid };
}

/** La cadena base de un rectángulo, que no pertenece a ninguna fila. */
function foundationStrands(l: Layout, foundation: number): Strand[] {
  const [left] = toPoint(l, 0, 0);
  const margin = (left - foundation) / 2;
  return Array.from({ length: foundation }, (_, i): Strand[] => {
    const [a, b] = [margin + i - 0.1, margin + i + 1.1];
    return [-0.18, 0.18].map((bulge) => ({
      path: [
        toPoint(l, a, bulge / 4),
        toPoint(l, a + 0.36, bulge),
        toPoint(l, b - 0.36, bulge),
        toPoint(l, b, -bulge / 8),
      ],
      width: YARN * 0.8,
    }));
  }).flat();
}

/** Parte de una vuelta, entre dos lugares y dos distancias. */
function tracePiece(
  ctx: CanvasRenderingContext2D,
  l: Layout,
  [from, to]: [number, number],
  [near, far]: [number, number],
) {
  if (!isRound(l)) {
    const [x, y] = toPoint(l, to, far);
    ctx.rect(x, y, to - from, far - near);
    return;
  }
  const angle = (a: number) => -Math.PI / 2 - a;
  const [x, y] = [l.width / 2, l.height / 2];
  ctx.moveTo(x + far * Math.cos(angle(from)), y + far * Math.sin(angle(from)));
  ctx.arc(x, y, far, angle(from), angle(to), true);
  ctx.lineTo(x + near * Math.cos(angle(to)), y + near * Math.sin(angle(to)));
  ctx.arc(x, y, near, angle(to), angle(from), false);
  ctx.closePath();
}

/** Sombra de una vuelta: entera o del primer al último punto de `span`. */
type Shadow = { span: [number, number] | null; ripples: boolean; strong: boolean };

/** Las sombras de los avisos de una vuelta; las zonas que se pisan se juntan en una. */
function shadowsOf(warnings: Warning[], count: number, closed: boolean): Shadow[] {
  const shadows: Shadow[] = [];
  for (const ripples of [true, false]) {
    const own = warnings.flatMap((w) =>
      w.kind !== "repeats" && w.ratio > 0 === ripples ? [w] : [],
    );
    const whole = own.filter((w) => w.kind === "width");
    if (whole.length > 0)
      shadows.push({ span: null, ripples, strong: whole.some((w) => w.level === "strong") });

    const zones = new Map<number, boolean>(); // posición → si el aviso es fuerte
    for (const w of own) {
      if (w.kind !== "zone") continue;
      for (let k = -ZONE_NEIGHBOURS; k <= ZONE_NEIGHBOURS; k++) {
        const at = closed ? (w.position + k + count) % count : w.position + k;
        if (at < 0 || at >= count) continue;
        zones.set(at, zones.get(at) || w.level === "strong");
      }
    }
    if (zones.size === count) {
      shadows.push({ span: null, ripples, strong: [...zones.values()].some(Boolean) });
      continue;
    }
    const next = (at: number) => (closed ? (at + 1) % count : at + 1);
    const before = (at: number) => (closed ? (at - 1 + count) % count : at - 1);
    for (const first of zones.keys()) {
      if (zones.has(before(first))) continue;
      let last = first;
      let strong = zones.get(first)!;
      while (zones.has(next(last))) {
        last = next(last);
        strong ||= zones.get(last)!;
      }
      shadows.push({ span: [first, last], ripples, strong });
    }
  }
  return shadows;
}

const SOFT = 4; // capas con que se difumina la orilla de una sombra

function shade(
  ctx: CanvasRenderingContext2D,
  l: Layout,
  boxes: StitchBox[],
  round: number,
  { span, ripples, strong }: Shadow,
) {
  const { inner, outer } = l.bands[round]!;
  const circle = isRound(l);
  const unit = circle ? 1 / outer : 1;
  const whole = circle ? 2 * Math.PI : boxes.reduce((sum, b) => sum + b.width, 0);
  const side = (position: number, step: 1 | -1) => {
    const { head, width } = boxes[position]!;
    return toPlace(l, head[0], head[1]).along + (step * width * unit) / 2;
  };
  let from = circle ? 0 : (l.width - whole) / 2;
  let to = from + whole;
  if (span) {
    // Las filas impares corren hacia la derecha: su último punto queda antes.
    const [first, last] = !circle && round % 2 === 1 ? [span[1], span[0]] : span;
    [from, to] = [side(first, -1), side(last, 1)];
    if (to <= from) to += whole; // cruza el inicio de la vuelta
  }

  const strength = (strong ? 0.62 : 0.36) / SOFT;
  const tone = (part: number) => `rgba(20,12,8,${(strength * part).toFixed(4)})`;
  let fill: CanvasGradient;
  if (ripples) {
    // Se ondula: pliegues claros y oscuros alternados.
    const waves = Math.max(2, Math.round((10 * (to - from)) / whole));
    const [x0] = toPoint(l, from, 0);
    fill = circle
      ? ctx.createConicGradient(-Math.PI / 2 - to, l.width / 2, l.height / 2)
      : ctx.createLinearGradient(x0, 0, x0 - (to - from), 0);
    const share = circle ? (to - from) / whole : 1;
    for (let i = 0; i <= waves * 6; i++) {
      const fold = (1 - Math.cos((i / 6) * 2 * Math.PI)) / 2;
      fill.addColorStop(Math.min(1, (i / (waves * 6)) * share), tone(fold));
    }
  } else {
    // Se ahueca: la orilla se hunde.
    const [near, far] = [inner - 0.3, outer + 0.2];
    fill = circle
      ? ctx.createRadialGradient(
          l.width / 2,
          l.height / 2,
          Math.max(0, near),
          l.width / 2,
          l.height / 2,
          far,
        )
      : ctx.createLinearGradient(0, toPoint(l, 0, near)[1], 0, toPoint(l, 0, far)[1]);
    fill.addColorStop(0, tone(0));
    fill.addColorStop((outer - near) / (far - near), tone(1));
    fill.addColorStop(1, tone(0));
  }
  ctx.fillStyle = fill;
  const complete = to - from >= whole;
  for (let k = 0; k < SOFT; k++) {
    const blur = (k - SOFT / 2) * 0.14;
    const trim = complete ? 0 : k * 0.35 * unit;
    ctx.beginPath();
    tracePiece(
      ctx,
      l,
      [from + trim, to - trim],
      [Math.max(0, inner + blur), outer + 0.2 - k * 0.14],
    );
    ctx.fill();
  }
}

function boxesByRound(l: Layout): StitchBox[][] {
  const rounds: StitchBox[][] = l.bands.map(() => []);
  for (const box of l.boxes) rounds[box.round]!.push(box);
  return rounds;
}

/** El punto que hay en un lugar, con sus cambios sueltos. */
function stitchOf(f: Fabric, { round, position }: StitchBox): StitchId {
  const { motif, changes } = f.rounds[round]!;
  return changes[String(position)] ?? motif[position % motif.length]!;
}

function prepare(ctx: CanvasRenderingContext2D, l: Layout, scale: number) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, l.width, l.height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

/** El tejido completo, con la sombra de sus avisos. */
export function paintFabric(
  ctx: CanvasRenderingContext2D,
  f: Fabric,
  l: Layout,
  warnings: Warning[][],
  scale: number,
): void {
  prepare(ctx, l, scale);
  const tones = tonesOf(f.color);
  const draw = (strands: Strand[]) => strands.forEach((s) => paintStrand(ctx, s, tones, scale));
  if (!isRound(l)) draw(foundationStrands(l, f.foundation));
  const rounds = boxesByRound(l);
  for (const boxes of rounds) {
    const strands = boxes.map((box) => strandsOf(l, box, stitchOf(f, box)));
    // La trenza va después: tapa las cabezas de sus postes y recibe encima la vuelta siguiente.
    for (const { body } of strands) draw(body);
    for (const { braid } of strands) draw(braid);
  }
  for (const [round, own] of warnings.entries()) {
    const boxes = rounds[round]!;
    for (const shadow of shadowsOf(own, boxes.length, isRound(l)))
      shade(ctx, l, boxes, round, shadow);
  }
}

/** Lo que se marca sobre el tejido sin volver a pintarlo. */
export type Marks = {
  selected: StitchBox[];
  current: StitchBox[];
  /** Al tejer: la vuelta en curso y lo ya tejido de ella. El resto queda bajo un velo. */
  working: { round: number; done: StitchBox[] } | null;
};

export function paintMarks(
  ctx: CanvasRenderingContext2D,
  f: Fabric,
  l: Layout,
  marks: Marks,
  colors: { veil: string; current: string; selected: string },
  scale: number,
): void {
  prepare(ctx, l, scale);
  /** La silueta de unos puntos, con las hebras `extra` más gruesas. */
  const silhouette = (boxes: StitchBox[], extra: number) => {
    for (const box of boxes) {
      const { body, braid } = strandsOf(l, box, stitchOf(f, box));
      for (const s of [...body, ...braid]) {
        ctx.beginPath();
        trace(ctx, s);
        ctx.lineWidth = s.width * 1.3 + extra;
        ctx.stroke();
      }
    }
  };
  const erase = (boxes: StitchBox[]) => {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "#000";
    silhouette(boxes, 0);
    ctx.globalCompositeOperation = "source-over";
  };
  const outline = (boxes: StitchBox[], color: string) => {
    if (boxes.length === 0) return;
    ctx.strokeStyle = color;
    silhouette(boxes, Math.max(0.22, 5 / scale));
    erase(boxes);
  };

  if (marks.working) {
    const { round, done } = marks.working;
    // Deja a la vista la trenza de la vuelta anterior, donde se clava la actual.
    const from = round === 0 ? 0 : l.bands[round]!.inner + 0.22;
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = colors.veil;
    ctx.beginPath();
    ctx.rect(0, 0, l.width, isRound(l) ? l.height : toPoint(l, 0, from)[1]);
    if (isRound(l) && from > 0) ctx.arc(l.width / 2, l.height / 2, from, 0, 2 * Math.PI);
    ctx.fill("evenodd");
    ctx.globalAlpha = 1;
    erase([...done, ...marks.current]);
  }
  outline(marks.current, colors.current);
  outline(marks.selected, colors.selected);
}
