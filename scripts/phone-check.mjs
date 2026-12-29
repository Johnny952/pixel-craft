// Measures the running app on phone screens in a real Chrome.
// Usage: node scripts/phone-check.mjs --url URL [--step name] [--shots folder]
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

export const SCREENS = [
  [360, 560],
  [360, 640],
  [390, 844],
  [844, 390],
];

/**
 * Runs inside the page, sent as source: fails if the seed named `name` did not load. With `walk`,
 * knits the whole work checking that «Siguiente» never moves, and goes back to the longest step.
 * `walk` lists the kinds of notice («note», «warning») that some step has to show.
 */
export async function knit(name, walk) {
  if (!document.body.textContent.includes(name)) throw new Error(`No se cargó «${name}»`);
  const button = (text) =>
    [...document.querySelectorAll("button")].find((el) => el.textContent.trim() === text);
  const next = button("Siguiente");
  if (!next) throw new Error("No hay botón «Siguiente»");
  if (!walk) return;
  const painted = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 50)));
  const place = () => JSON.stringify(next.getBoundingClientRect());
  const start = place();
  let steps = 0;
  let longest = -1;
  let length = 0;
  const shown = new Set();
  let scrolled = false;
  for (;;) {
    const size = document.querySelector(".knit-instruction").textContent.length;
    if (size > length) [longest, length] = [steps, size];
    const notice = document.querySelector(".knit-notice");
    if (notice) shown.add(notice.dataset.kind);
    scrolled ||= !!document.querySelector(".knit-more");
    if (next.disabled) break;
    if (steps > 50) throw new Error("El tejido no termina");
    next.click();
    steps++;
    await painted();
    if (place() !== start) throw new Error(`«Siguiente» se movió en el paso ${steps}`);
  }
  const names = { note: "una nota", warning: "un aviso" };
  for (const kind of walk)
    if (!shown.has(kind)) throw new Error(`Ningún paso mostró ${names[kind]}`);
  if (!scrolled) throw new Error("Ninguna instrucción fue tan larga como para desplazarse");
  for (; steps > longest; steps--) {
    button("Anterior").click();
    await painted();
    if (place() !== start) throw new Error(`«Siguiente» se movió al volver al paso ${steps - 1}`);
  }
}

const act = (name, walk) => `(${knit})(${JSON.stringify(name)}, ${JSON.stringify(walk) ?? false})`;
const image = { path: "/imagen?paso=tejer", seedAt: "/imagen", seed: "knit-image.json" };
const fabric = { path: "/tejidos?paso=tejer", seedAt: "/imagen", seed: "knit-fabric.json" };
const editing = { path: "/tejidos?paso=vueltas", seedAt: "/imagen", seed: "knit-fabric.json" };

// Sent as source: fails if the seed named `name` is not the one open, then opens `tab` or the list.
const onRounds = (name, total, tab) => `(async () => {
  const button = () => [...document.querySelectorAll("button")].find((b) => / de ${total}$/.test(b.textContent.trim()));
  if (!document.body.textContent.includes(${JSON.stringify(name)}) || !button())
    throw new Error("No se cargó «" + ${JSON.stringify(name)} + "»");
  const tab = ${JSON.stringify(tab ?? null)};
  if (tab) [...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent === tab).click();
  else button().click();
  await new Promise((done) => setTimeout(done, 300));
  if (tab && !document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.includes(tab))
    throw new Error("No se abrió la pestaña «" + tab + "»");
  if (!tab && document.querySelectorAll('[role="dialog"] li').length !== ${total})
    throw new Error("La lista no muestra ${total} vueltas");
})()`;

// Sent as source, with the round list open: chooses a round, then reopens it and closes it with
// «Cerrar»; fails if either one breaks the screen or logs an error.
const onListClosed = (total) => `(async () => {
  const errors = [];
  const log = console.error;
  console.error = (...args) => (errors.push(String(args[0])), log(...args));
  const wait = () => new Promise((done) => setTimeout(done, 300));
  const opener = () => [...document.querySelectorAll("button")].find((b) => / de ${total}$/.test(b.textContent.trim()));
  const closed = async (target) => {
    target.click();
    // The sheet leaves with an animation: give it up to three seconds.
    for (let i = 0; i < 10 && (i === 0 || document.querySelector('[role="dialog"]')); i++) await wait();
    if (errors.length) throw new Error("Al cerrar la lista: " + errors[0]);
    if (document.querySelector('[role="dialog"]') || !opener()) throw new Error("Cerrar la lista rompió la pantalla");
  };
  await closed(document.querySelector('[role="dialog"] li button'));
  opener().click();
  await wait();
  await closed(document.querySelector('[role="dialog"] [aria-label="Cerrar"]'));
})()`;

// Sent as source: fails if the seed named `name` is not the one open on «Color y medida».
const onMeasure = (name) => `(() => {
  if (!document.body.textContent.includes(${JSON.stringify(name)}) || !document.querySelector('[aria-label="Medida final"]'))
    throw new Error("No se cargó «" + ${JSON.stringify(name)} + "»");
})()`;

// Sent as source: fails unless «Crear tejido» can be seen whole without scrolling .
const onStart = `(() => {
  const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Crear tejido");
  if (!b) throw new Error("No está el inicio");
  const r = b.getBoundingClientRect();
  const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
  // The middle of each edge: rounded corners are not part of the button.
  const whole = [[x, r.top + 2], [x, r.bottom - 2], [r.left + 2, y], [r.right - 2, y]].every(([x, y]) => {
    const top = document.elementFromPoint(x, y);
    return top === b || b.contains(top);
  });
  if (!whole || r.top < 0 || r.bottom > innerHeight) throw new Error("«Crear tejido» no se ve entero al abrir Inicio");
})()`;

// Sent as source: each fails if the menu is not showing what the step is about.
const onMenu = (text) =>
  `(() => { const card = document.querySelector(".menu-go"); if (!card?.textContent.includes(${JSON.stringify(text)})) throw new Error("El menú no muestra «" + ${JSON.stringify(text)} + "»"); })()`;
const openSaved = (count) => `(async () => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Mis guardados"))?.click();
  for (let tries = 0; tries < 100 && document.querySelectorAll(".saved-work").length < ${count}; tries++)
    await new Promise((done) => setTimeout(done, 50));
  const shown = document.querySelectorAll(".saved-work").length;
  if (shown !== ${count}) throw new Error("La lista muestra " + shown + " guardados de ${count}");
})()`;

/**
 * What to measure. `seed` names one or more files in scripts/phone-seeds that are imported first,
 * `times` times over, on `seedAt` when `path` has nowhere to import; `act` is JavaScript run in the
 * page before measuring (throwing is a problem). With `large`, the text is then doubled and what
 * counts is that the page does not scroll and what `enlarge` asks.
 *
 * @type {{ name: string, path: string, seedAt?: string, seed?: string | string[], times?: number, act?: string, large?: boolean }[]}
 */
const framing = { path: "/imagen?paso=foto", seedAt: "/imagen", seed: "photo.json" };
// Sent as source: fails if the seed named `name` is not the one open. Without `tab`, the
// photo step has no photo to show; with it, opens that tab over the photo.
const onPhoto = (name, tab) => `(async () => {
  if (!document.body.textContent.includes(${JSON.stringify(name)}))
    throw new Error("No se cargó «" + ${JSON.stringify(name)} + "»");
  const tab = ${JSON.stringify(tab ?? null)};
  if (!tab) {
    if (![...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Elegir foto"))
      throw new Error("No se ve la pantalla sin foto");
    return;
  }
  if (!document.querySelector('[data-testid="photo-surface"] canvas'))
    throw new Error("No se ve la foto");
  [...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim() === tab).click();
  await new Promise((done) => setTimeout(done, 300));
  if (document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim() !== tab)
    throw new Error("No se abrió la pestaña «" + tab + "»");
})()`;

const colors = { path: "/imagen?paso=colores", seedAt: "/imagen", seed: "colors-32.json" };
const size = { ...colors, path: "/imagen?paso=medidas" };
// The same pattern with every input changed and work to protect: the longest notice.
const ASK = "Cambios por actualizar";
const asked = { ...colors, seed: "colors-ask.json" };
// Sent as source: fails if the seed named `name` is not the one open. Opens `tab` under the
// pattern and, with `sheet`, the first thread's sheet. With the `ASK` seed, its state must show.
const onStep = (tab, sheet, name = "Treinta y dos colores") => `(async () => {
  if (!document.body.textContent.includes(${JSON.stringify(name)}))
    throw new Error("No se cargó «" + ${JSON.stringify(name)} + "»");
  if (${name === ASK}) {
    const said = document.querySelector(".step-drawing").textContent;
    if (!said.includes("Actualizar")) throw new Error("No se ve el aviso de «Actualizar»");
  }
  if (!document.querySelector(".step-drawing canvas")) throw new Error("No se ve el dibujo");
  const wait = () => new Promise((done) => setTimeout(done, 300));
  const tab = ${JSON.stringify(tab)};
  [...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim() === tab).click();
  await wait();
  if (document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim() !== tab)
    throw new Error("No se abrió la pestaña «" + tab + "»");
  const yarns = document.querySelectorAll(".step-yarns button");
  if (tab === "Paleta" && yarns.length !== 32)
    throw new Error("La paleta tiene " + yarns.length + " colores, no 32");
  if (!${!!sheet}) return;
  yarns[0].click();
  await wait();
  if (!document.querySelector(".color-sheet")) throw new Error("No se abrió la hoja del color");
})()`;

// Sent as source: with the pattern loaded, picks up the brush, so the measured screen is the
// painting one: the five tools, the 32 threads in their own box and the cleanup apart.
const onRetouch = (name = "Treinta y dos colores") => `(async () => {
  if (!document.body.textContent.includes(${JSON.stringify(name)}))
    throw new Error("No se cargó «" + ${JSON.stringify(name)} + "»");
  if (!document.querySelector(".step-drawing canvas")) throw new Error("No se ve el dibujo");
  const tools = document.querySelectorAll(".retouch-tools button");
  if (tools.length !== 5) throw new Error("Hay " + tools.length + " herramientas, no 5");
  tools[1].click();
  await new Promise((done) => setTimeout(done, 300));
  if (tools[1].getAttribute("aria-pressed") !== "true") throw new Error("No se eligió el pincel");
  const yarns = document.querySelectorAll(".retouch-yarns button");
  if (yarns.length !== 32) throw new Error("La paleta tiene " + yarns.length + " colores, no 32");
})()`;

// Sent as source, after `act`: fails unless the whole «Actualizar» notice is in view, 8 px away from
// the sides of its box, and its button can be pressed, next to the text.
const onNotice = (act) => `(async () => {
  await ${act};
  const button = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Actualizar");
  if (!button) throw new Error("No está el aviso de «Actualizar»");
  const notice = button.parentElement;
  const text = notice.querySelector("p");
  if (!/^Cambiaste .+, .+ y .+/.test(text.textContent)) throw new Error("El aviso no es el más largo: " + text.textContent);
  const box = notice.getBoundingClientRect();
  if (box.top < 0 || box.left < 0 || box.bottom > innerHeight || box.right > innerWidth)
    throw new Error("El aviso de «Actualizar» se sale de la pantalla");
  for (const el of [text, button]) {
    const r = el.getBoundingClientRect();
    for (const y of [r.top + 2, r.bottom - 2]) {
      const top = document.elementFromPoint(r.left + r.width / 2, y);
      if (!top || !el.contains(top)) throw new Error("El aviso de «Actualizar» no se ve entero");
    }
  }
  const around = notice.parentElement.getBoundingClientRect();
  const sides = [box.left - around.left, around.right - box.right].map(Math.round);
  if (sides.some((side) => side < 8)) throw new Error("El aviso de «Actualizar» queda a " + sides.join(" y ") + " px de los lados, no a 8");
  if (button.getBoundingClientRect().left < text.getBoundingClientRect().right)
    throw new Error("«Actualizar» no queda al lado del texto");
})()`;

// Sent as source: opens the «Más» sheet of a design step and, with `part`, the help on it.
const onSheet = (part) => `(async () => {
  // Long enough for the sheet or the dialog to finish coming in.
  const wait = () => new Promise((done) => setTimeout(done, 700));
  const more = document.querySelector('[aria-label="Más"]');
  if (!more) throw new Error("No hay botón «Más»");
  more.click();
  await wait();
  const help = [...document.querySelectorAll('[role="dialog"] button')].find(
    (b) => b.textContent.trim() === "Ayuda",
  );
  if (!help) throw new Error("No se abrió la hoja «Más»");
  const part = ${JSON.stringify(part ?? null)};
  if (!part) return;
  help.click();
  await wait();
  const tab = [...document.querySelectorAll(".help-parts button")].find(
    (b) => b.textContent.trim() === part,
  );
  if (!tab) throw new Error("No se abrió la ayuda con «" + part + "»");
  tab.click();
  await wait();
  if (tab.getAttribute("aria-pressed") !== "true")
    throw new Error("No se eligió «" + part + "» en la ayuda");
})()`;

export const STEPS = [
  {
    name: "menu",
    path: "/",
    seedAt: "/imagen",
    seed: "knit-image.json",
    act: onMenu("Muestra de medida"),
  },
  { name: "menu-empty", path: "/", act: onMenu("tulipanes") },
  {
    name: "saved",
    path: "/",
    seedAt: "/imagen",
    seed: ["knit-image.json", "knit-fabric.json"],
    times: 6,
    act: openSaved(12),
  },
  { name: "home", path: "/imagen", act: onPhoto("Mi nuevo patrón") },
  {
    name: "photo-empty",
    path: "/imagen?paso=foto",
    seedAt: "/imagen",
    seed: "knit-image.json",
    act: onPhoto("Muestra de medida"),
  },
  { name: "photo-framing", ...framing, act: onPhoto("Foto de medida", "Encuadre") },
  { name: "photo-layers", ...framing, act: onPhoto("Foto de medida", "Capas") },
  { name: "photo-fine", ...framing, act: onPhoto("Foto de medida", "Ajuste fino") },
  { name: "size-size", ...size, act: onStep("Tamaño") },
  { name: "size-stitch", ...size, act: onStep("Puntada") },
  { name: "size-reading", ...size, act: onStep("Lectura") },
  { name: "colors-count", ...colors, act: onStep("Cantidad") },
  { name: "colors-palette", ...colors, act: onStep("Paleta") },
  { name: "colors-image", ...colors, act: onStep("Imagen") },
  { name: "colors-advanced", ...colors, act: onStep("Avanzado") },
  { name: "color-sheet", ...colors, act: onStep("Paleta", true) },
  { name: "size-ask", ...asked, path: size.path, act: onStep("Tamaño", false, ASK) },
  { name: "colors-ask", ...asked, act: onNotice(onStep("Cantidad", false, ASK)) },
  {
    name: "retouch-ask",
    ...asked,
    path: "/imagen?paso=retoques",
    act: onNotice(onRetouch(ASK)),
  },
  { name: "image-knit-ask", ...asked, path: "/imagen?paso=tejer", act: onNotice(act(ASK)) },
  { name: "retouch", ...colors, path: "/imagen?paso=retoques", act: onRetouch() },
  { name: "image-knit", ...image, act: act("Muestra de medida") },
  {
    name: "fabric-start",
    path: "/tejidos",
    act: onStart,
  },
  { name: "fabric-rounds-stitch", ...editing, act: onRounds("Tapete de medida", 4, "Punto") },
  { name: "fabric-rounds-motif", ...editing, act: onRounds("Tapete de medida", 4, "Motivo") },
  {
    name: "fabric-rounds-repeats",
    ...editing,
    act: onRounds("Tapete de medida", 4, "Repeticiones"),
  },
  {
    name: "fabric-round-list",
    ...editing,
    seed: "knit-fabric-60.json",
    act: onRounds("Tapete de sesenta", 60),
    after: onListClosed(60),
  },
  {
    name: "fabric-measure",
    ...editing,
    path: "/tejidos?paso=medida",
    act: onMeasure("Tapete de medida"),
  },
  { name: "fabric-knit", ...fabric, act: act("Tapete de medida") },
  // En una foto no hay avisos, solo notas.
  { name: "knit-image", ...image, act: act("Muestra de medida", ["note"]) },
  { name: "knit-fabric", ...fabric, act: act("Tapete de medida", ["note", "warning"]) },
  // Con la letra al 200 %, sobre el paso de texto más largo.
  { name: "knit-image-large", ...image, act: act("Muestra de medida", ["note"]), large: true },
  {
    name: "knit-fabric-large",
    ...fabric,
    act: act("Tapete de medida", ["note", "warning"]),
    large: true,
  },
  // La hoja ⋯ y la ayuda de diseñar, que se desplazan por dentro.
  { name: "sheet-image", ...colors, act: onSheet(), reach: true },
  { name: "sheet-fabric", ...editing, act: onSheet(), reach: true },
  ...[
    ["photo", "Foto y tamaño"],
    ["colors", "Colores"],
    ["knit", "Tejer"],
    ["save", "Guardar"],
  ].map(([name, part]) => ({
    name: `help-image-${name}`,
    ...colors,
    act: onSheet(part),
    reach: true,
  })),
  ...[
    ["start", "Empezar"],
    ["adjust", "Ajustar"],
  ].map(([name, part]) => ({
    name: `help-fabric-${name}`,
    ...editing,
    act: onSheet(part),
    reach: true,
  })),
];

const CHROME = "/usr/bin/google-chrome";
const SEEDS = path.join(path.dirname(fileURLToPath(import.meta.url)), "phone-seeds");
const PARALLEL = 8;
const TIMEOUT = 15_000;

/**
 * Runs inside the page, sent as source: doubles every text, as the phone's text size does (the
 * sizes are in px, so the browser's own setting would not reach them), and fails unless
 * «Siguiente», «Anterior» and the drawing's buttons can still be seen whole and, when knitting, no lines of the box are
 * on top of each other, the number of the row can be read and a whole line of the current
 * instruction is in view.
 */
export async function enlarge() {
  const all = [...document.querySelectorAll("body *")];
  const sizes = all.map((el) => parseFloat(getComputedStyle(el).fontSize));
  all.forEach((el, i) => el.style?.setProperty("font-size", `${sizes[i] * 2}px`, "important"));
  await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 300)));
  const found = [];
  // Seen: inside the screen and nothing on top of, or cutting, any of its corners.
  const seen = (el, r, inset) =>
    r.top >= 0 &&
    r.left >= 0 &&
    r.bottom <= innerHeight + 0.5 &&
    r.right <= innerWidth + 0.5 &&
    [r.left + inset, r.right - inset].every((x) =>
      [r.top + inset, r.bottom - inset].every((y) => el.contains(document.elementFromPoint(x, y))),
    );
  const buttons = [...document.querySelectorAll("button")];
  const next = buttons.find((b) => b.textContent.trim().endsWith("Siguiente"));
  if (!next) throw new Error("No hay botón «Siguiente»");
  const previous = buttons.find((b) => b.textContent.trim().endsWith("Anterior"));
  for (const [name, button] of [
    ["Siguiente", next],
    ["Anterior", previous],
  ]) {
    if (!button) continue;
    // A disabled button ignores the pointer, and so would not be found under it.
    button.style.pointerEvents = "auto";
    if (!seen(button, button.getBoundingClientRect(), 6))
      found.push(`«${name}» no se ve entero`);
  }

  const onDrawing = [...document.querySelectorAll(".work-canvas button")];
  if (onDrawing.some((b) => !b.disabled && !seen(b, b.getBoundingClientRect(), 6)))
    found.push("los botones del dibujo no se ven enteros");

  const instruction = document.querySelector(".knit-instruction");
  if (instruction) {
    const crowded = [...document.querySelectorAll(".knit-box, .knit-box *")].find(
      (el) =>
        [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim()) &&
        parseFloat(getComputedStyle(el).lineHeight) < parseFloat(getComputedStyle(el).fontSize),
    );
    if (crowded)
      found.push(`las líneas se montan en «${crowded.textContent.trim().slice(0, 30)}»`);

    const texts = (root) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      return nodes;
    };
    const rects = (node, from = 0, to = node.textContent.length) => {
      const range = document.createRange();
      range.setStart(node, from);
      range.setEnd(node, to);
      return [...range.getClientRects()].filter((r) => r.width && r.height);
    };

    const label = document.querySelector(".knit-label > span");
    const node = label && texts(label)[0];
    const number = node && /\d+/.exec(node.textContent);
    if (number) {
      const [r] = rects(node, number.index, number.index + number[0].length);
      if (!r || !seen(label, r, 2)) found.push("no se lee el número de la vuelta");
    }

    // The words of one line share their middle, whatever their size or family.
    const lines = [];
    for (const text of texts(instruction))
      for (const r of rects(text)) {
        const middle = (r.top + r.bottom) / 2;
        const line = lines.find((l) => middle > l.top && middle < l.bottom);
        if (line) line.rects.push(r);
        else lines.push({ top: r.top, bottom: r.bottom, rects: [r] });
      }
    // Four pixels in: a font's box is a little taller than its line.
    if (!lines.some((l) => l.rects.every((r) => seen(instruction, r, 4))))
      found.push("no se ve entera ni una línea de la instrucción");
  }
  if (found.length) throw new Error(`Con la letra al 200 % ${found.join("; ")}`);
}

/** What is wrong with one measured screen, in words. */
export function problems(report) {
  const found = [];
  const { width, height, scrollWidth, scrollHeight } = report.page;
  if (scrollHeight > height)
    found.push(`La página se desplaza: ${scrollHeight} de ${height} px de alto`);
  if (scrollWidth > width)
    found.push(`La página se desplaza: ${scrollWidth} de ${width} px de ancho`);
  found.push(...targetProblems(report.targets, report.page));
  // What the boxes showed with each control scrolled into them; the same fault is said once.
  for (const view of report.views ?? [])
    found.push(...targetProblems(view, report.page).filter((p) => !found.includes(p)));
  for (const name of report.unreached ?? []) found.push(`«${name}» no se puede medir`);
  for (const t of report.texts)
    if (t.size < 14) found.push(`«${t.name}» tiene texto de ${t.size} px`);
  for (const f of report.fields)
    if (f.size < 16) found.push(`El campo «${f.name}» tiene texto de ${f.size} px`);
  return found;
}

/** What is wrong with the targets as they are on screen at one moment. */
function targetProblems(targets, { width, height }) {
  const found = [];
  // A target is its control and each of its labels; a flat box is one with no labels.
  const parts = (t) => t.rects ?? [t];
  for (const t of targets) {
    if (!fits(parts(t))) {
      const [main] = [...parts(t)].sort((a, b) => b.width * b.height - a.width * a.height);
      found.push(`«${t.name}» mide ${main.width}×${main.height}`);
    }
    const past = (r) =>
      r.x < -0.5 || r.y < -0.5 || r.x + r.width > width + 0.5 || r.y + r.height > height + 0.5;
    if (parts(t).some((r) => r.seen !== null && past(r.seen ?? r.shown ?? r)))
      found.push(`«${t.name}» se sale de la pantalla`);
    else if (t.cut) found.push(`«${t.name}» queda cortado`);
  }
  const reached = (t) =>
    parts(t)
      .map((r) => (r.shown === undefined ? r : r.shown))
      .filter(Boolean);
  targets.forEach((a, i) => {
    for (const b of targets.slice(i + 1))
      if (reached(a).some((one) => reached(b).some((other) => overlap(one, other))))
        found.push(`«${a.name}» y «${b.name}» se superponen`);
  });
  return found;
}

/** Whether a 44×44 square fits in what the rectangles cover, touching or wrapping ones included. */
function fits(rects) {
  const inside = (x, y) =>
    rects.some((r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
  // The middle of each strip that the rectangles' edges cut a 44 px side into.
  const middles = (from, edges) => {
    const cuts = [from, from + 44, ...edges.filter((e) => e > from && e < from + 44)];
    cuts.sort((a, b) => a - b);
    return cuts.slice(1).flatMap((end, i) => (end - cuts[i] > 0.05 ? [(cuts[i] + end) / 2] : []));
  };
  const across = rects.flatMap((r) => [r.x, r.x + r.width]);
  const down = rects.flatMap((r) => [r.y, r.y + r.height]);
  // If the square fits anywhere, it also fits pushed against a left edge and a top edge.
  return rects.some(({ x }) =>
    rects.some(({ y }) =>
      middles(x, across).every((mx) => middles(y, down).every((my) => inside(mx, my))),
    ),
  );
}

function overlap(a, b) {
  return (
    Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) &&
    Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y)
  );
}

/**
 * Runs inside the page: it is sent as source, so it cannot use anything from this file.
 * With `reach`, every control is also scrolled into view inside its boxes and measured there,
 * one that cannot be brought whole into view is named, and scrolled out text counts too.
 */
export function collect(reach) {
  const round = (n) => Math.round(n * 10) / 10;
  const label = (el) =>
    (
      el.getAttribute("aria-label") ||
      el.labels?.[0]?.textContent ||
      el.textContent ||
      el.title ||
      el.placeholder ||
      el.tagName.toLowerCase()
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);
  const visible = (el) => {
    if (!el.checkVisibility({ visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    // 1×1 is the screen-reader-only pattern.
    return r.width > 1 && r.height > 1;
  };
  // What the boxes around an element let through of its box, null if nothing: `seen` after
  // those that scroll (the rest can be brought back), `shown` also after those that hide.
  const through = (el, box) => {
    const clipped = (b, clip, x, y) =>
      b && {
        left: x ? Math.max(b.left, clip.left) : b.left,
        right: x ? Math.min(b.right, clip.right) : b.right,
        top: y ? Math.max(b.top, clip.top) : b.top,
        bottom: y ? Math.min(b.bottom, clip.bottom) : b.bottom,
      };
    const some = (b) => (b && b.right - b.left > 0.5 && b.bottom - b.top > 0.5 ? b : null);
    let seen = box;
    let shown = box;
    let cut = false;
    let { position } = getComputedStyle(el);
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (p === document.documentElement) break;
      const style = getComputedStyle(p);
      // Fixed and absolute elements escape the ancestors that do not contain them.
      const contains =
        [style.transform, style.perspective, style.filter].some((v) => v && v !== "none") ||
        (position === "absolute" ? !["", "static"].includes(style.position) : position !== "fixed");
      if (!contains) continue;
      position = style.position;
      const clip = p.getBoundingClientRect();
      const scrollX = /auto|scroll/.test(style.overflowX);
      const scrollY = /auto|scroll/.test(style.overflowY);
      const hideX = /hidden|clip/.test(style.overflowX);
      const hideY = /hidden|clip/.test(style.overflowY);
      cut ||=
        !!seen &&
        ((hideX && (seen.left < clip.left - 0.5 || seen.right > clip.right + 0.5)) ||
          (hideY && (seen.top < clip.top - 0.5 || seen.bottom > clip.bottom + 0.5)));
      seen = some(clipped(seen, clip, scrollX, scrollY));
      shown = some(clipped(shown, clip, scrollX || hideX, scrollY || hideY));
    }
    return { seen, shown, cut: cut && !!seen };
  };
  // From rounded edges, so that rectangles that touch still do.
  const rect = (b) =>
    b && {
      x: round(b.left),
      y: round(b.top),
      width: round(round(b.right) - round(b.left)),
      height: round(round(b.bottom) - round(b.top)),
    };

  // An open sheet leaves the rest of the page unreachable: its siblings are marked, not hidden.
  const behind = [];
  for (const dialog of document.querySelectorAll("[role=dialog], [role=alertdialog], dialog")) {
    if (!visible(dialog)) continue;
    for (let p = dialog; p !== document.body; p = p.parentElement)
      for (const other of p.parentElement.children)
        if (other !== p && other.matches('[aria-hidden="true"], [inert]')) behind.push(other);
  }
  const blocked = (el) => behind.some((b) => b.contains(el));

  const selector =
    "button, a[href], input, select, textarea, [role=button], [role=tab], [role=slider]";
  const controls = [...document.querySelectorAll(selector)].filter((el) => !blocked(el));
  const partsOf = (el) => [el, ...(el.labels ?? [])];
  const onScreen = () => {
    const targets = [];
    for (const el of controls) {
      const parts = partsOf(el)
        .filter(visible)
        .map((e) => {
          const box = e.getBoundingClientRect();
          return { box, ...through(e, box) };
        });
      if (!parts.some((part) => part.seen)) continue;
      targets.push({
        name: label(el),
        rects: parts.map(({ box, seen, shown }) => ({
          ...rect(box),
          seen: rect(seen),
          shown: rect(shown),
        })),
        cut: parts.some((part) => part.cut),
      });
    }
    return targets;
  };
  const targets = onScreen();

  // Scrolls the boxes that scroll, never the page, until `el` is in the middle of them.
  const bring = (el) => {
    const moved = [];
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const style = getComputedStyle(p);
      for (const [overflow, scroll, start, end] of [
        [style.overflowX, "scrollLeft", "left", "right"],
        [style.overflowY, "scrollTop", "top", "bottom"],
      ]) {
        if (!/auto|scroll/.test(overflow)) continue;
        const r = el.getBoundingClientRect();
        const clip = p.getBoundingClientRect();
        if (r[start] >= clip[start] && r[end] <= clip[end]) continue;
        moved.push([p, scroll, p[scroll]]);
        p[scroll] += (r[start] + r[end] - clip[start] - clip[end]) / 2;
      }
    }
    return moved;
  };
  // Whole inside the screen, with nothing cutting it or on top of its middle.
  const whole = (el) => {
    const box = el.getBoundingClientRect();
    const { shown } = through(el, box);
    const inScreen =
      box.left >= -0.5 &&
      box.top >= -0.5 &&
      box.right <= innerWidth + 0.5 &&
      box.bottom <= innerHeight + 0.5;
    if (!shown || !inScreen) return false;
    if (["left", "top", "right", "bottom"].some((side) => Math.abs(shown[side] - box[side]) > 0.5))
      return false;
    // A disabled control ignores the pointer, and so would not be found under it.
    const before = el.style.pointerEvents;
    el.style.pointerEvents = "auto";
    const under = document.elementFromPoint(
      (box.left + box.right) / 2,
      (box.top + box.bottom) / 2,
    );
    el.style.pointerEvents = before;
    return el.contains(under);
  };
  const views = [];
  const unreached = [];
  for (const el of reach ? controls : []) {
    // Decoration and what the page does not show are not controls anyone has to reach.
    if (el.closest('[aria-hidden="true"]') || !el.checkVisibility({ visibilityProperty: true }))
      continue;
    const parts = partsOf(el).filter(visible);
    // 1×1 is the screen-reader-only pattern; any other control without a size is squeezed.
    const forReaders = () => {
      const r = el.getBoundingClientRect();
      return r.width === 1 && r.height === 1;
    };
    let reached = parts.length > 0 || forReaders();
    for (const part of parts) {
      const moved = bring(part);
      if (moved.length) views.push(onScreen());
      reached = whole(part) && reached;
      for (const [p, scroll, was] of moved.reverse()) p[scroll] = was;
    }
    if (!reached) unreached.push(label(el));
  }

  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.replace(/\s+/g, " ").trim();
    const el = node.parentElement;
    if (!text || el.closest("script, style, noscript, option") || !visible(el)) continue;
    if (blocked(el) || (!reach && !through(el, el.getBoundingClientRect()).seen)) continue;
    // SVG text is drawn at the scale of its viewBox.
    const scale = el instanceof SVGElement ? (el.getScreenCTM?.()?.a ?? 1) : 1;
    texts.push({
      name: text.slice(0, 40),
      size: round(parseFloat(getComputedStyle(el).fontSize) * scale),
    });
  }

  const untyped = ["checkbox", "radio", "range", "color", "file", "button", "submit", "hidden"];
  const fields = [...document.querySelectorAll("input, select, textarea")]
    .filter((el) => !untyped.includes(el.type) && visible(el))
    .map((el) => ({ name: label(el), size: round(parseFloat(getComputedStyle(el).fontSize)) }));

  const root = document.documentElement;
  const { scrollWidth, scrollHeight } = root;
  return { scrollWidth, scrollHeight, targets, views, unreached, texts, fields };
}

/** Runs inside the page: resolves once it has loaded its data and stopped changing. */
function settled() {
  return new Promise((resolve) => {
    let timer;
    const observer = new MutationObserver(() => wait());
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (document.querySelector(".loading-project")) return wait();
        await document.fonts.ready;
        observer.disconnect();
        resolve(true);
      }, 500);
    };
    observer.observe(document, { subtree: true, childList: true, characterData: true });
    wait();
  });
}

function withTimeout(promise, what) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Sin respuesta: ${what}`)), TIMEOUT);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** Starts its own headless Chrome and speaks the DevTools protocol with it. */
async function openChrome() {
  const profile = await mkdtemp(path.join(tmpdir(), "phone-check-"));
  // Its own process group, so that closing it takes its helper processes too.
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
    ],
    { stdio: ["ignore", "ignore", "pipe"], detached: true },
  );
  const exited = new Promise((resolve) => {
    chrome.once("exit", resolve);
    chrome.once("error", resolve);
  });
  const kill = () => {
    try {
      process.kill(-chrome.pid, "SIGKILL");
    } catch {
      // Already gone.
    }
  };
  const close = async () => {
    kill();
    await exited;
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };
  const interrupted = () => void close().finally(() => process.exit(130));
  process.once("SIGINT", interrupted);
  process.once("SIGTERM", interrupted);
  const stop = async () => {
    process.off("SIGINT", interrupted);
    process.off("SIGTERM", interrupted);
    await close();
  };

  try {
    const address = await withTimeout(
      new Promise((resolve, reject) => {
        let log = "";
        chrome.stderr.on("data", (chunk) => {
          log += chunk;
          const match = /DevTools listening on (ws:\S+)/.exec(log);
          if (match) resolve(match[1]);
        });
        chrome.once("error", reject);
        chrome.once("exit", () => reject(new Error(`Chrome se cerró: ${log.slice(-500)}`)));
      }),
      "Chrome no arrancó",
    );
    const socket = new WebSocket(address);
    await withTimeout(
      new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = () => reject(new Error("No se pudo hablar con Chrome"));
      }),
      "conexión con Chrome",
    );

    let last = 0;
    const waiting = new Map();
    const listeners = new Set();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      const call = waiting.get(message.id);
      if (!call) return listeners.forEach((listener) => listener(message));
      waiting.delete(message.id);
      if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`));
      else call.resolve(message.result);
    };
    socket.onclose = () => {
      for (const call of waiting.values()) call.reject(new Error("Chrome se cerró"));
    };
    const send = (method, params = {}, sessionId) =>
      withTimeout(
        new Promise((resolve, reject) => {
          const id = ++last;
          waiting.set(id, { method, resolve, reject });
          socket.send(JSON.stringify({ id, method, params, sessionId }));
        }),
        method,
      );
    const event = (method, sessionId) =>
      withTimeout(
        new Promise((resolve) => {
          const listener = (message) => {
            if (message.method !== method || message.sessionId !== sessionId) return;
            listeners.delete(listener);
            resolve(message.params);
          };
          listeners.add(listener);
        }),
        method,
      );
    return { send, event, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

/** One step on one screen, in a browser context of its own so nothing saved leaks between them. */
async function measureOne(chrome, url, step, [width, height], shots) {
  const { browserContextId } = await chrome.send("Target.createBrowserContext");
  try {
    const { targetId } = await chrome.send("Target.createTarget", {
      url: "about:blank",
      browserContextId,
    });
    const { sessionId } = await chrome.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (method, params) => chrome.send(method, params, sessionId);
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails)
        throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    const settle = () => evaluate(`(${settled})()`);
    const open = async (at = step.path) => {
      const loaded = chrome.event("Page.loadEventFired", sessionId);
      const { errorText } = await send("Page.navigate", { url: new URL(at, url).href });
      if (errorText) throw new Error(`No se pudo abrir ${at}: ${errorText}`);
      await loaded;
      await settle();
    };

    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await open(step.seedAt);

    if (step.seed) {
      const files = Array.from({ length: step.times ?? 1 }, () => [step.seed].flat()).flat();
      for (const [index, file] of files.entries()) {
        // Importing may leave the page it was done on.
        if (index) await open(step.seedAt);
        const { root } = await send("DOM.getDocument");
        const { nodeId } = await send("DOM.querySelector", {
          nodeId: root.nodeId,
          selector: 'input[type="file"][accept*="json"]',
        });
        if (!nodeId) throw new Error(`${step.seedAt ?? step.path} no tiene dónde importar ${file}`);
        await send("DOM.setFileInputFiles", { nodeId, files: [path.resolve(SEEDS, file)] });
        await settle();
      }
      await open();
    }

    const found = [];
    if (step.act) {
      try {
        await evaluate(step.act);
        await settle();
      } catch (error) {
        found.push(`act falló: ${error.message.split("\n")[0]}`);
      }
    }
    if (step.large) {
      try {
        await evaluate(`(${enlarge})()`);
      } catch (error) {
        found.push(error.message.split("\n")[0]);
      }
    }
    // At 200 % the controls are still measured, scrolled into view; the text sizes are not.
    const reach = !!(step.reach || step.large);
    const { scrollWidth, scrollHeight, ...report } = await evaluate(`(${collect})(${reach})`);
    const audited = step.large ? { ...report, texts: [], fields: [] } : report;
    found.push(...problems({ page: { width, height, scrollWidth, scrollHeight }, ...audited }));

    if (shots) {
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(path.join(shots, `${step.name}-${width}x${height}.png`), data, "base64");
    }
    // What closes the screen just measured goes after the shot.
    if (step.after) {
      try {
        await evaluate(step.after);
      } catch (error) {
        found.push(`after falló: ${error.message.split("\n")[0]}`);
      }
    }
    return found;
  } finally {
    await chrome.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  }
}

/** Measures every step on every screen, several tabs at a time. */
export async function measure(url, steps, shots) {
  if (shots) await mkdir(shots, { recursive: true });
  const jobs = steps.flatMap((step) => SCREENS.map((screen) => ({ step, screen })));
  const chrome = await openChrome();
  try {
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        job.found = await measureOne(chrome, url, job.step, job.screen, shots);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    return jobs;
  } finally {
    await chrome.stop();
  }
}

async function main() {
  const { values } = parseArgs({
    options: { url: { type: "string" }, step: { type: "string" }, shots: { type: "string" } },
  });
  if (!values.url) throw new Error("Falta --url");
  const steps = values.step ? STEPS.filter((step) => step.name === values.step) : STEPS;
  if (!steps.length)
    throw new Error(`No hay paso «${values.step}»: ${STEPS.map((s) => s.name).join(", ")}`);

  let failed = false;
  for (const { step, screen, found } of await measure(values.url, steps, values.shots)) {
    const state = found.length ? `${found.length} problemas` : "bien";
    console.log(`\n${step.name} ${screen.join("×")}: ${state}`);
    for (const problem of found) console.log(`  ${problem}`);
    if (found.length) failed = true;
  }
  process.exitCode = failed ? 1 : 0;
}

const script = process.argv[1];
if (script && import.meta.url === pathToFileURL(await realpath(script)).href) await main();
