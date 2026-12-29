import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collect, enlarge, problems, SCREENS, STEPS } from "./phone-check.mjs";

const clean = {
  page: { width: 360, height: 640, scrollWidth: 360, scrollHeight: 640 },
  targets: [],
  texts: [],
  fields: [],
};
const box = (name, x, y, width, height) => ({ name, x, y, width, height });

describe("problems", () => {
  it("accepts a screen with nothing wrong", () => {
    expect(problems(clean)).toEqual([]);
  });

  it("reports a page that scrolls", () => {
    expect(problems({ ...clean, page: { ...clean.page, scrollHeight: 700 } })).toEqual([
      "La página se desplaza: 700 de 640 px de alto",
    ]);
    expect(problems({ ...clean, page: { ...clean.page, scrollWidth: 400 } })).toEqual([
      "La página se desplaza: 400 de 360 px de ancho",
    ]);
  });

  it("reports small and overlapping targets", () => {
    expect(problems({ ...clean, targets: [box("Girar", 0, 0, 43, 44)] })).toEqual([
      "«Girar» mide 43×44",
    ]);
    expect(
      problems({ ...clean, targets: [box("A", 0, 0, 44, 44), box("B", 40, 0, 44, 44)] }),
    ).toEqual(["«A» y «B» se superponen"]);
    expect(
      problems({ ...clean, targets: [box("A", 0, 0, 44, 44), box("B", 44, 0, 44, 44)] }),
    ).toEqual([]);
  });

  it("compares only what a scrolling box lets through", () => {
    const hidden = { ...box("A", 0, 0, 44, 88), shown: box("A", 0, 0, 44, 44) };
    expect(problems({ ...clean, targets: [hidden, box("B", 0, 44, 44, 44)] })).toEqual([]);
  });

  it("reports small text and small fields", () => {
    expect(problems({ ...clean, texts: [{ name: "Vuelta", size: 13 }] })).toEqual([
      "«Vuelta» tiene texto de 13 px",
    ]);
    expect(problems({ ...clean, fields: [{ name: "Nombre", size: 14 }] })).toEqual([
      "El campo «Nombre» tiene texto de 14 px",
    ]);
  });
});

// jsdom has no layout: each element says where it is with data-box="x y width height".
describe("collect", () => {
  beforeEach(() => {
    Element.prototype.checkVisibility = () => true;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function () {
      const [x, y, width, height] = (this.dataset.box ?? "0 0 0 0").split(" ").map(Number);
      return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height };
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete Element.prototype.checkVisibility;
    document.body.innerHTML = "";
  });

  const measured = (html) => {
    document.body.innerHTML = html;
    return problems({ ...collect(), page: clean.page });
  };
  const button = (name, at, style = "") =>
    `<button data-box="${at}" style="${style}">${name}</button>`;
  const frame = (overflow, at, content) =>
    `<div data-box="${at}" style="overflow-x:${overflow};overflow-y:${overflow}">${content}</div>`;

  it("reports a target pushed off the screen", () => {
    expect(measured(button("Siguiente", "0 600 44 44"))).toEqual([
      "«Siguiente» se sale de la pantalla",
    ]);
    expect(measured(button("Siguiente", "330 0 44 44"))).toEqual([
      "«Siguiente» se sale de la pantalla",
    ]);
  });

  it("reports a target cut by a box that does not scroll", () => {
    for (const overflow of ["hidden", "clip"])
      expect(measured(frame(overflow, "0 0 360 100", button("Siguiente", "0 80 44 44")))).toEqual([
        "«Siguiente» queda cortado",
      ]);
    expect(measured(frame("hidden", "0 0 360 100", button("Fuera", "0 200 44 44")))).toEqual([
      "«Fuera» queda cortado",
    ]);
  });

  it("leaves alone what scrolling its box brings into view", () => {
    const list = button("Visible", "0 80 44 44") + button("Abajo", "0 700 44 44");
    expect(measured(frame("auto", "0 0 360 100", list))).toEqual([]);
    expect(measured(frame("hidden", "0 0 360 300", frame("auto", "0 0 360 100", list)))).toEqual(
      [],
    );
  });

  it("lets a fixed target out of a box that hides its overflow", () => {
    expect(
      measured(frame("hidden", "0 0 10 10", button("Ayuda", "100 100 44 44", "position:fixed"))),
    ).toEqual([]);
  });

  it("skips what is behind an open dialog", () => {
    const behind = (attribute) =>
      `<main ${attribute}>${button("Detrás", "0 0 100 50")}<p data-box="0 60 100 12" style="font-size:10px">texto</p></main>`;
    const dialog = `<div role="dialog" data-box="0 0 360 300">${button("Cerrar", "20 0 44 44")}</div>`;
    for (const attribute of ['aria-hidden="true"', "inert"])
      expect(measured(behind(attribute) + dialog)).toEqual([]);
  });

  it("still reports overlaps inside a dialog, and hidden decoration without one", () => {
    const pair = button("A", "0 0 44 44") + button("B", "20 0 44 44");
    expect(measured(`<div role="dialog">${pair}</div>`)).toEqual(["«A» y «B» se superponen"]);
    expect(measured(`<div aria-hidden="true">${pair}</div>`)).toEqual(["«A» y «B» se superponen"]);
  });

  const labelled = (label, field) =>
    `<label for="f" data-box="${label}">Nombre</label><input id="f" data-box="${field}" style="font-size:16px">`;

  it("does not add the gap between a field and its label to its size", () => {
    expect(measured(labelled("0 0 100 20", "0 26 100 20"))).toEqual(["«Nombre» mide 100×20"]);
  });

  it("adds up a label that touches or wraps its field", () => {
    expect(measured(labelled("0 0 100 24", "0 24 100 20"))).toEqual([]);
    expect(measured(labelled("0 0 100 44", "0 10 20 20"))).toEqual([]);
  });

  it("does not take the gap for part of the target when looking for overlaps", () => {
    expect(
      measured(labelled("0 0 100 44", "0 100 100 44") + button("Entre", "0 50 44 44")),
    ).toEqual([]);
  });

  it("measures a textarea as a target", () => {
    expect(measured('<textarea data-box="0 0 100 30" style="font-size:16px"></textarea>')).toEqual([
      "«textarea» mide 100×30",
    ]);
  });
});

// jsdom has no layout: every box is 0 0 100 20, moved by its `data-top`, and `covered` says
// which of them something else is on top of.
describe("enlarge", () => {
  let covered;
  const rect = (el) => {
    const top = Number(el.closest("[data-top]")?.dataset.top ?? 0);
    return { top, bottom: top + 20, left: 0, right: 100, width: 100, height: 20 };
  };
  beforeEach(() => {
    covered = () => false;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function () {
      return rect(this);
    });
    Range.prototype.getClientRects = function () {
      return [rect(this.startContainer.parentElement)];
    };
    document.elementFromPoint = (x, y) =>
      [...document.querySelectorAll("body *")].findLast(
        (el) => !covered(el) && rect(el).top <= y && y <= rect(el).bottom,
      ) ?? null;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete Range.prototype.getClientRects;
    delete document.elementFromPoint;
    document.body.innerHTML = "";
  });

  const knitting = ({ side = "20px", before = 60 } = {}) => {
    document.body.innerHTML = `
      <div class="knit-box">
        <p class="knit-label" data-top="0"><span>Vuelta 2 de 11</span></p>
        <p class="knit-side" data-top="${before}" style="line-height:${side}">tres cadenas</p>
        <div class="knit-instruction" data-top="100"><span>alto</span></div>
      </div>
      <button data-top="200">Anterior</button><button data-top="300">Siguiente</button>`;
    for (const el of document.querySelectorAll("body *")) el.style.fontSize = "14px";
  };
  const hide = (selector) => (el) => !!el.closest(selector);

  it("accepts a box that can be read with the text at 200 %", async () => {
    knitting({ side: "40px" });
    await expect(enlarge()).resolves.toBeUndefined();
  });

  it("fails on lines on top of each other", async () => {
    knitting();
    await expect(enlarge()).rejects.toThrow("las líneas se montan en «tres cadenas»");
  });

  it("fails when the number of the row or every line of the instruction is hidden", async () => {
    knitting({ side: "40px" });
    const label = hide(".knit-label");
    const current = hide(".knit-instruction");
    covered = (el) => label(el) || current(el);
    await expect(enlarge()).rejects.toThrow(
      "no se lee el número de la vuelta; no se ve entera ni una línea de la instrucción",
    );
  });

  it("fails when a button of the drawing is not whole", async () => {
    knitting({ side: "40px" });
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div class="work-canvas"><button data-top="400">+</button></div>',
    );
    covered = hide(".work-canvas");
    await expect(enlarge()).rejects.toThrow("los botones del dibujo no se ven enteros");
  });

  it("fails when an advance button is not whole", async () => {
    knitting({ side: "40px" });
    covered = hide("button");
    await expect(enlarge()).rejects.toThrow(
      "«Siguiente» no se ve entero; «Anterior» no se ve entero",
    );
  });
});

// Al 200 % y en las hojas: cada control se lleva a la vista antes de medirlo. Here each box
// moves up by the scrollTop of the elements around it, as scrolling them would.
describe("collect, reaching every control", () => {
  let covered;
  const rect = (el) => {
    let [x, y, width, height] = (el.dataset.box ?? "0 0 0 0").split(" ").map(Number);
    for (let p = el.parentElement; p; p = p.parentElement) y -= p.scrollTop;
    return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height };
  };
  beforeEach(() => {
    covered = () => false;
    Element.prototype.checkVisibility = () => true;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function () {
      return rect(this);
    });
    document.elementFromPoint = (x, y) =>
      [...document.querySelectorAll("body *")].findLast((el) => {
        const r = rect(el);
        return !covered(el) && r.left <= x && x <= r.right && r.top <= y && y <= r.bottom;
      }) ?? null;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete Element.prototype.checkVisibility;
    delete document.elementFromPoint;
    document.body.innerHTML = "";
  });

  const button = (name, at) => `<button data-box="${at}">${name}</button>`;
  const frame = (overflow, content, at = "0 0 360 100") =>
    `<div class="frame" data-box="${at}" style="overflow-x:${overflow};overflow-y:${overflow}">${content}</div>`;
  const measured = (html) => {
    document.body.innerHTML = html;
    for (const el of document.querySelectorAll(".frame"))
      Object.defineProperty(el, "scrollTop", { value: 0, writable: true });
    return problems({ ...collect(true), page: clean.page });
  };

  it("measures a control that scrolling its box brings into view", () => {
    const list = frame("auto", button("Abajo", "0 700 100 20"));
    expect(measured(list)).toEqual(["«Abajo» mide 100×20"]);
    expect(document.querySelector(".frame").scrollTop).toBe(0);
  });

  it("accepts controls that are all whole once reached", () => {
    const list = button("Arriba", "0 0 100 44") + button("Abajo", "0 700 100 44");
    expect(measured(frame("auto", list))).toEqual([]);
  });

  it("names a control that no scrolling brings whole into view", () => {
    const tall = frame("auto", button("Alto", "0 0 100 200"));
    expect(measured(tall)).toEqual(["«Alto» no se puede medir"]);
    const hidden = frame("hidden", button("Fuera", "0 200 100 44"));
    expect(measured(hidden)).toContain("«Fuera» no se puede medir");
    expect(measured(button("Lejos", "0 900 100 44"))).toContain("«Lejos» no se puede medir");
  });

  it("names a control with something on top of it", () => {
    covered = (el) => el.tagName === "BUTTON";
    const under = `<div data-box="0 0 100 44">${button("Debajo", "0 0 100 44")}</div>`;
    expect(measured(under)).toEqual(["«Debajo» no se puede medir"]);
  });

  it("names a control squeezed to nothing, not one kept for screen readers", () => {
    expect(measured(button("Aplastado", "0 0 100 0"))).toEqual(["«Aplastado» no se puede medir"]);
    expect(measured(button("Lector", "0 0 1 1"))).toEqual([]);
    expect(measured('<input aria-hidden="true" data-box="0 0 0 0">')).toEqual([]);
  });

  it("finds overlaps among controls that are only seen after scrolling", () => {
    const pair = button("A", "0 700 100 44") + button("B", "60 700 100 44");
    expect(measured(frame("auto", pair))).toEqual(["«A» y «B» se superponen"]);
  });

  it("measures the text that is scrolled out of view", () => {
    const text = '<p data-box="0 700 100 12" style="font-size:10px">letra</p>';
    expect(measured(frame("auto", text))).toEqual(["«letra» tiene texto de 10 px"]);
  });
});

describe("the measured screens and steps", () => {
  it("uses the phone sizes", () => {
    expect(SCREENS).toEqual([
      [360, 560],
      [360, 640],
      [390, 844],
      [844, 390],
    ]);
  });

  it("requires every screen to pass, also Tejer with the text at 200 %", () => {
    expect(STEPS.filter((step) => step.pending)).toEqual([]);
    expect(STEPS.map((step) => [step.name, step.path])).toEqual([
      ["menu", "/"],
      ["menu-empty", "/"],
      ["saved", "/"],
      ["home", "/imagen"],
      ["photo-empty", "/imagen?paso=foto"],
      ["photo-framing", "/imagen?paso=foto"],
      ["photo-layers", "/imagen?paso=foto"],
      ["photo-fine", "/imagen?paso=foto"],
      ["size-size", "/imagen?paso=medidas"],
      ["size-stitch", "/imagen?paso=medidas"],
      ["size-reading", "/imagen?paso=medidas"],
      ["colors-count", "/imagen?paso=colores"],
      ["colors-palette", "/imagen?paso=colores"],
      ["colors-image", "/imagen?paso=colores"],
      ["colors-advanced", "/imagen?paso=colores"],
      ["color-sheet", "/imagen?paso=colores"],
      ["size-ask", "/imagen?paso=medidas"],
      ["colors-ask", "/imagen?paso=colores"],
      ["retouch-ask", "/imagen?paso=retoques"],
      ["image-knit-ask", "/imagen?paso=tejer"],
      ["retouch", "/imagen?paso=retoques"],
      ["image-knit", "/imagen?paso=tejer"],
      ["fabric-start", "/tejidos"],
      ["fabric-rounds-stitch", "/tejidos?paso=vueltas"],
      ["fabric-rounds-motif", "/tejidos?paso=vueltas"],
      ["fabric-rounds-repeats", "/tejidos?paso=vueltas"],
      ["fabric-round-list", "/tejidos?paso=vueltas"],
      ["fabric-measure", "/tejidos?paso=medida"],
      ["fabric-knit", "/tejidos?paso=tejer"],
      ["knit-image", "/imagen?paso=tejer"],
      ["knit-fabric", "/tejidos?paso=tejer"],
      ["knit-image-large", "/imagen?paso=tejer"],
      ["knit-fabric-large", "/tejidos?paso=tejer"],
      ["sheet-image", "/imagen?paso=colores"],
      ["sheet-fabric", "/tejidos?paso=vueltas"],
      ["help-image-photo", "/imagen?paso=colores"],
      ["help-image-colors", "/imagen?paso=colores"],
      ["help-image-knit", "/imagen?paso=colores"],
      ["help-image-save", "/imagen?paso=colores"],
      ["help-fabric-start", "/tejidos?paso=vueltas"],
      ["help-fabric-adjust", "/tejidos?paso=vueltas"],
    ]);
    expect(STEPS.filter((step) => step.large).map((step) => step.name)).toEqual([
      "knit-image-large",
      "knit-fabric-large",
    ]);
  });

  it("reaches every control in the design sheets and the help", () => {
    const reached = STEPS.filter((step) => step.reach).map((step) => step.name);
    expect(reached).toEqual(STEPS.map((s) => s.name).filter((n) => /^(sheet|help)-/.test(n)));
    expect(reached).toHaveLength(8);
  });

  it("fills the saved list with twelve works of both modes", () => {
    const saved = STEPS.find((step) => step.name === "saved");
    expect([saved.seed, saved.times]).toEqual([["knit-image.json", "knit-fabric.json"], 6]);
  });
});
