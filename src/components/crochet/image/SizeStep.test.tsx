import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, afterAll, beforeAll } from "vitest";
import { applyCompilation } from "@/lib/crochet/compilation-result";
import { defaultProject } from "@/lib/crochet/defaults";
import { imageKnitting } from "@/lib/crochet/knitting";
import { lineKey } from "@/lib/crochet/line-notes";
import { patternDocument } from "@/lib/crochet/pattern-pdf";
import { buildLines } from "@/lib/crochet/reading";
import { keepLayerInside } from "@/lib/crochet/layers";
import { adoptPattern } from "@/lib/crochet/recalculation";
import { physicalDimensions, worldSize } from "@/lib/crochet/stitches";
import type { Project, ReadingMode, StitchId } from "@/lib/crochet/types";
import { sizeLabel, settingsSize } from "@/lib/crochet/yarn";
import { stubCanvas } from "../fabric/canvas-stubs";
import { SizeStep } from "./SizeStep";

// These steps show tabs on the phone only; the tests drive them there.
const desk = window.matchMedia;
beforeAll(() => {
  window.matchMedia = (query: string) => ({ ...desk(query), matches: true });
});
afterAll(() => {
  window.matchMedia = desk;
});

beforeEach(() => {
  stubCanvas();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let current: Project;
/** Cambia el proyecto por fuera del paso. */
let elsewhere: (fn: (p: Project) => Project) => void;
function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  current = project;
  elsewhere = (fn) => act(() => setProject(fn));
  return <SizeStep project={project} update={(fn) => setProject((p) => fn(p))} />;
}
const base = (): Project => ({ ...defaultProject(), pattern: null });
const type = (label: string, value: string) => {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

const layer = {
  id: "l",
  name: "x",
  src: "data:image/png;base64,AA==",
  naturalW: 1,
  naturalH: 1,
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
  opacity: 1,
  crop: { x: 0, y: 0, w: 1, h: 1 },
  visible: true,
};
/** A project whose pattern matches its photo and settings. */
function made(sides = { cols: 10, rows: 10 }, photo = layer): Project {
  const settings = { ...defaultProject().settings, ...sides };
  const { cols, rows } = physicalDimensions(settings);
  const unmade: Project = { ...defaultProject(), settings, pattern: null, layers: [photo] };
  return applyCompilation(
    unmade,
    { cells: new Array<number>(cols * rows).fill(0), palette: [[255, 255, 255]] },
    cols,
    rows,
  );
}
const AUTO = /se actualiza al entrar en Colores/;
const ASK = /se queda como está hasta que pulses «Actualizar» en Colores/;
const NO_PHOTO = /Sin foto, el patrón no se puede recalcular/;
/** Which of the three messages are under the drawing. */
const messages = () => [AUTO, ASK, NO_PHOTO].filter((m) => screen.queryByText(m));

describe("SizeStep", () => {
  it("Tamaño muestra la medida final y no pasa de 10.000 puntos", () => {
    render(<Harness initial={base()} />);
    expect(screen.getByRole("tabpanel").textContent).toContain(
      sizeLabel(settingsSize(current.settings)),
    );
    type("Columnas (puntos)", "200");
    expect(current.settings.cols * current.settings.rows).toBeLessThanOrEqual(10_000);
    expect(current.settings.cols).toBe(Math.floor(10_000 / 64));
    type("Filas", "400");
    expect(current.settings.cols * current.settings.rows).toBeLessThanOrEqual(10_000);
    expect(screen.getByRole("tabpanel").textContent).toContain("10.000 puntos");
    fireEvent.click(screen.getByRole("button", { name: "Restablecer columnas" }));
    expect(current.settings.cols * current.settings.rows).toBeLessThanOrEqual(10_000);
  });
  it("Puntada: tipo y muestra de 10 cm; Lectura: sentido y esquina", () => {
    render(<Harness initial={base()} />);
    tab("Puntada");
    fireEvent.change(screen.getByLabelText(/Tipo de puntada/), { target: { value: "c2c" } });
    expect(current.settings).toMatchObject({ stitch: "c2c", reading: "diagonal" });
    fireEvent.click(screen.getByRole("button", { name: "Restablecer tipo de puntada" }));
    expect(current.settings).toMatchObject({ stitch: "sc", reading: "zigzag" });
    type("Puntos en 10 cm", "22");
    expect(current.settings.yarn?.samples?.sc?.stitches).toBe(22);
    fireEvent.click(screen.getByRole("button", { name: "Restablecer muestra" }));
    expect(current.settings.yarn?.samples?.sc?.stitches).toBeUndefined();
    tab("Lectura");
    fireEvent.change(screen.getByLabelText("Lectura"), { target: { value: "linear" } });
    fireEvent.change(screen.getByLabelText("Esquina de inicio"), { target: { value: "tl" } });
    expect(current.settings).toMatchObject({ reading: "linear", start: "tl" });
    fireEvent.click(screen.getByRole("button", { name: "Restablecer lectura" }));
    fireEvent.click(screen.getByRole("button", { name: "Restablecer esquina" }));
    expect(current.settings).toMatchObject({ reading: "zigzag", start: "br" });
  });
  it.each([
    ["c2c", "Bloques en 10 cm"],
    ["filet", "Mallas en 10 cm"],
  ] as const)("la muestra de %s se pide en sus unidades", (stitch, label) => {
    const project = base();
    render(<Harness initial={{ ...project, settings: { ...project.settings, stitch } }} />);
    tab("Puntada");
    expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe("6");
  });
  it("sin retoques avisa de que el dibujo se actualiza al entrar en Colores", () => {
    render(<Harness initial={made()} />);
    expect(messages()).toEqual([]);
    type("Columnas (puntos)", "12");
    expect(messages()).toEqual([AUTO]);
  });
  it("con trabajo propio avisa de que el dibujo se queda hasta pulsar Actualizar", () => {
    const project = made();
    render(<Harness initial={{ ...project, pattern: { ...project.pattern!, edited: true } }} />);
    expect(messages()).toEqual([]);
    type("Columnas (puntos)", "12");
    expect(messages()).toEqual([ASK]);
  });
  it("con patrón y sin foto visible explica que no se puede recalcular", () => {
    render(<Harness initial={{ ...made(), layers: [{ ...layer, visible: false }] }} />);
    expect(messages()).toEqual([NO_PHOTO]);
    type("Columnas (puntos)", "12");
    expect(messages()).toEqual([NO_PHOTO]);
  });
  it("sin patrón todavía no muestra ningún aviso", () => {
    render(<Harness initial={{ ...base(), layers: [layer] }} />);
    type("Columnas (puntos)", "12");
    expect(messages()).toEqual([]);
  });
});

const stitched = (stitch: StitchId, reading: ReadingMode): Project => {
  const project = made();
  const settings = { ...project.settings, stitch, reading };
  return applyCompilation(
    { ...project, settings, pattern: null },
    { cells: project.pattern!.cells, palette: [[255, 255, 255]] },
    10,
    10,
  );
};
/** Halfway through, with a note on the line in hand. */
const started = (project: Project): Project => {
  const settings = { ...project.settings, cols: 10, rows: 10 };
  const line = buildLines(settings, "row").lines[2]!;
  return {
    ...project,
    progress: { mode: "row", step: 1, position: 23 },
    lineNotes: { [lineKey(settings, "row", line)]: { text: "Cambia de hilo" } },
  };
};
/** What Tejer and the PDF make of the project. */
const worked = (project: Project) => {
  const { order } = buildLines({ ...project.settings, cols: 10, rows: 10 }, "row");
  return {
    order,
    done: order.slice(0, project.progress.position),
    next: order[project.progress.position],
    view: imageKnitting(project),
    written: patternDocument(project)
      .pages.flatMap((page) => page.content.match(/(Fila|Diagonal) \d+, hacia/g) ?? [])
      .join(" "),
  };
};
const chooseStitch = (value: StitchId) => {
  tab("Puntada");
  fireEvent.change(screen.getByLabelText(/Tipo de puntada/), { target: { value } });
};
const chooseReading = (value: ReadingMode) => {
  tab("Lectura");
  fireEvent.change(screen.getByLabelText("Lectura"), { target: { value } });
};
const resetReading = () => {
  tab("Lectura");
  fireEvent.click(screen.getByRole("button", { name: "Restablecer lectura" }));
};

describe("SizeStep: la lectura espera al patrón", () => {
  it.each([
    ["de ahora", (p: Project) => p],
    [
      "guardado sin madeFor ni madeWith",
      (p: Project) => {
        const { madeFor: _, madeWith: __, ...pattern } = p.pattern!;
        return adoptPattern({ ...p, pattern });
      },
    ],
  ])("con un patrón %s, pasar a C2C no mueve lo tejido", (_, saved) => {
    const project = saved(started(made()));
    const before = worked(project);
    expect(before.view.notice?.text).toBe("Cambia de hilo");
    expect(before.written).toContain("Fila 1, hacia");
    render(<Harness initial={project} />);
    chooseStitch("c2c");
    expect(current.settings).toMatchObject({ stitch: "c2c", reading: "zigzag" });
    expect(worked(current)).toEqual(before);
  });

  it.each([
    ["diagonal", "sc"],
    ["linear", "dc"],
  ] as const)("con un patrón C2C leído %s, la otra puntada no la cambia", (reading, stitch) => {
    render(<Harness initial={started(stitched("c2c", reading))} />);
    const before = worked(current);
    chooseStitch(stitch);
    expect(current.settings).toMatchObject({ stitch, reading });
    expect(worked(current)).toEqual(before);
  });

  it.each([
    ["sc", "linear", "c2c"],
    ["c2c", "zigzag", "sc"],
  ] as const)("de %s leído %s, ir a %s y volver no cambia nada", (from, reading, to) => {
    const project = stitched(from, reading);
    render(<Harness initial={project} />);
    chooseStitch(to);
    chooseStitch(from);
    expect(current.settings).toEqual(project.settings);
  });

  it("restablecer la puntada tampoco cambia la lectura", () => {
    render(<Harness initial={stitched("c2c", "diagonal")} />);
    tab("Puntada");
    fireEvent.click(screen.getByRole("button", { name: "Restablecer tipo de puntada" }));
    expect(current.settings).toMatchObject({ stitch: "sc", reading: "diagonal" });
  });

  it.each([
    ["sc", "c2c", "zigzag"],
    ["c2c", "sc", "diagonal"],
  ] as const)("patrón de %s con %s pendiente: restablecer da %s", (from, to, reading) => {
    render(<Harness initial={stitched(from, "linear")} />);
    chooseStitch(to);
    resetReading();
    expect(current.settings.reading).toBe(reading);
  });

  it("elegir la Lectura sigue siendo inmediato", () => {
    render(<Harness initial={made()} />);
    chooseReading("diagonal");
    expect(current.settings.reading).toBe("diagonal");
  });

  it("sin patrón, la puntada cambia la lectura al instante y respeta lineal", () => {
    render(<Harness initial={base()} />);
    chooseStitch("c2c");
    expect(current.settings.reading).toBe("diagonal");
    chooseStitch("dc");
    expect(current.settings.reading).toBe("zigzag");
    chooseReading("linear");
    chooseStitch("sc");
    expect(current.settings.reading).toBe("linear");
  });
});

describe("SizeStep: las capas al cambiar la cuadrícula", () => {
  const initial = (): Project => {
    const { settings, ...rest } = base();
    const sides = { ...settings, cols: 100, rows: 100 };
    const world = worldSize(sides);
    const corner = { ...layer, naturalW: 40, naturalH: 40, x: world.width - 20 };
    return { ...rest, settings: sides, layers: [{ ...corner, y: world.height - 20 }] };
  };
  const expected = (from: Project, sides: { cols?: number; rows?: number }) => {
    const world = worldSize({ ...from.settings, ...sides });
    return from.layers.map((l) => keepLayerInside(l, world));
  };

  it.each([
    ["Columnas (puntos)", "cols", "Restablecer columnas"],
    ["Filas", "rows", "Restablecer filas"],
  ] as const)("%s: cada capa queda dentro de las medidas nuevas", (label, key, reset) => {
    const from = initial();
    render(<Harness initial={from} />);
    type(label, "30");
    expect(current.layers).toEqual(expected(from, { [key]: 30 }));
    expect(current.layers).not.toEqual(from.layers);
    fireEvent.click(screen.getByRole("button", { name: reset }));
    expect(current.settings[key]).not.toBe(30);
    expect(current.layers).toEqual(expected(from, { [key]: current.settings[key] }));
  });

  it("los números a medio teclear no arrastran las capas", () => {
    const from = initial();
    render(<Harness initial={from} />);
    const input = screen.getByLabelText("Columnas (puntos)");
    fireEvent.focus(input);
    for (const value of ["", "1", "12", "120"]) fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
    expect(current.layers).toEqual(expected(from, { cols: 120 }));
  });

  const custom = (gaugeStitches = 18): Project => {
    const from = initial();
    const settings = { ...from.settings, stitch: "custom" as const, gaugeStitches };
    const world = worldSize(settings);
    return { ...from, settings, layers: [{ ...from.layers[0]!, y: world.height - 20 }] };
  };
  /** Las capas de `from`, acomodadas a la cuadrícula de los ajustes que quedaron puestos. */
  const reshaped = (from: Project) => {
    const world = worldSize(current.settings);
    expect(world.height).toBeLessThan(worldSize(from.settings).height);
    return from.layers.map((l) => keepLayerInside(l, world));
  };

  it("cambiar la puntada deja cada capa dentro del alto nuevo", () => {
    const from = initial();
    render(<Harness initial={from} />);
    chooseStitch("c2c");
    expect(current.layers).toEqual(reshaped(from));
  });

  it("restablecer la puntada también las acomoda", () => {
    const tall = initial();
    const settings = { ...tall.settings, stitch: "dc" as const };
    const y = worldSize(settings).height - 20;
    const from = { ...tall, settings, layers: [{ ...tall.layers[0]!, y }] };
    render(<Harness initial={from} />);
    tab("Puntada");
    fireEvent.click(screen.getByRole("button", { name: "Restablecer tipo de puntada" }));
    expect(current.layers).toEqual(reshaped(from));
  });

  it.each([
    ["Puntos en 10 cm", ["", "1", "15"]],
    // El 99 aplasta la cuadrícula más que el 30: partir de él dejaría la capa más arriba.
    ["Filas en 10 cm", ["", "9", "99", "", "3", "30"]],
  ])("muestra, %s: acomoda desde como estaban antes de teclear", (label, keys) => {
    const from = custom();
    render(<Harness initial={from} />);
    tab("Puntada");
    const input = screen.getByLabelText(label);
    fireEvent.focus(input);
    for (const value of keys) fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
    expect(current.layers).toEqual(reshaped(from));
  });

  it("restablecer la muestra también las acomoda", () => {
    const from = custom(30);
    render(<Harness initial={from} />);
    tab("Puntada");
    fireEvent.click(screen.getByRole("button", { name: "Restablecer muestra" }));
    expect(current.layers).toEqual(reshaped(from));
  });
});

describe("SizeStep: la cuadrícula del mismo tamaño no mueve las capas", () => {
  /** Una capa guardada fuera de la cuadrícula. */
  const outside = (over: Partial<Project["settings"]> = {}): Project => {
    const project = base();
    return {
      ...project,
      settings: { ...project.settings, ...over },
      layers: [{ ...layer, naturalW: 40, naturalH: 40, x: -40, y: -30 }],
    };
  };

  it("pasar de C2C a filet", () => {
    const from = outside({ stitch: "c2c" });
    render(<Harness initial={from} />);
    chooseStitch("filet");
    expect(current.settings.stitch).toBe("filet");
    expect(current.layers).toEqual(from.layers);
  });

  it.each([
    ["Tamaño", "Restablecer columnas", {}],
    ["Tamaño", "Restablecer filas", {}],
    ["Puntada", "Restablecer tipo de puntada", {}],
    ["Puntada", "Restablecer muestra", { stitch: "custom" }],
  ] as const)("%s: «%s» sin nada que cambiar", (name, button, over) => {
    const from = outside(over);
    render(<Harness initial={from} />);
    tab(name);
    fireEvent.click(screen.getByRole("button", { name: button }));
    expect(current.layers).toEqual(from.layers);
  });

  it.each([
    ["Tamaño", "Columnas (puntos)", "cols", "12", {}],
    ["Tamaño", "Filas", "rows", "12", {}],
    ["Puntada", "Puntos en 10 cm", "gaugeStitches", "4", { stitch: "custom" }],
    ["Puntada", "Filas en 10 cm", "gaugeRows", "4", { stitch: "custom" }],
  ] as const)(
    "%s, %s: teclear otro número y volver al inicial",
    (name, label, key, other, over) => {
      const from = outside(over);
      render(<Harness initial={from} />);
      tab(name);
      const input = screen.getByLabelText(label);
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: other } });
      expect(current.settings[key]).toBe(Number(other));
      expect(current.layers).not.toEqual(from.layers);
      fireEvent.change(input, { target: { value: String(from.settings[key]) } });
      fireEvent.blur(input);
      expect(current.settings[key]).toBe(from.settings[key]);
      expect(current.layers).toEqual(from.layers);
    },
  );
});

describe("SizeStep: probar y volver deja la foto donde estaba", () => {
  /** 64×64 en punto bajo, con una foto centrada y ajustada, y el patrón al día. */
  const framed = (naturalW: number, naturalH: number): Project => {
    const sides = { cols: 64, rows: 64 };
    const world = worldSize({ ...defaultProject().settings, ...sides });
    const scale = Math.min(world.width / naturalW, world.height / naturalH);
    const [x, y] = [world.width / 2, world.height / 2];
    return made(sides, { ...layer, naturalW, naturalH, scale, x, y });
  };
  const COLS = "Columnas (puntos)";

  it.each([
    [
      "punto bajo → C2C → punto bajo",
      [1000, 1000],
      () => chooseStitch("c2c"),
      () => chooseStitch("sc"),
    ],
    ["filas 64 → 50 → 64", [1200, 900], () => type("Filas", "50"), () => type("Filas", "64")],
    ["columnas 64 → 50 → 64", [900, 1200], () => type(COLS, "50"), () => type(COLS, "64")],
  ] as const)("%s", (_, [w, h], there, back) => {
    const from = framed(w, h);
    render(<Harness initial={from} />);
    there();
    expect(current.layers).not.toEqual(from.layers);
    expect(messages()).toEqual([AUTO]);
    back();
    expect(current.settings).toEqual(from.settings);
    expect(current.layers).toEqual(from.layers);
    expect(messages()).toEqual([]);
  });

  it("también tras varios cambios en pestañas distintas", () => {
    const from = framed(900, 1200);
    render(<Harness initial={from} />);
    type(COLS, "50");
    chooseStitch("c2c");
    tab("Tamaño");
    type("Filas", "20");
    type(COLS, "64");
    type("Filas", "64");
    chooseStitch("sc");
    expect(current.layers).toEqual(from.layers);
    expect(messages()).toEqual([]);
  });

  it("si la foto se mueve por otra vía, no se pierde ese cambio", () => {
    render(<Harness initial={framed(900, 1200)} />);
    type(COLS, "50");
    elsewhere((p) => ({ ...p, layers: p.layers.map((l) => ({ ...l, x: 260, scale: 0.2 })) }));
    const moved = current.layers;
    type(COLS, "64");
    expect(current.layers).toEqual(moved);
    type(COLS, "10");
    expect(current.layers).not.toEqual(moved);
    type(COLS, "64");
    expect(current.layers).toEqual(expected(moved));
  });

  it("si entra otro proyecto, parte de sus capas", () => {
    render(<Harness initial={framed(900, 1200)} />);
    type(COLS, "50");
    const other = framed(1000, 1000);
    elsewhere(() => other);
    type(COLS, "50");
    type(COLS, "64");
    expect(current).toEqual(other);
  });

  it("si cambia la cuadrícula por otra vía, parte de lo que hay", () => {
    render(<Harness initial={framed(900, 1200)} />);
    type(COLS, "50");
    elsewhere((p) => ({ ...p, settings: { ...p.settings, cols: 60 } }));
    const found = current.layers;
    type(COLS, "64");
    expect(current.layers).toEqual(expected(found));
  });

  /** `from`, acomodadas a la cuadrícula de ahora. */
  const expected = (from: Project["layers"]) =>
    from.map((l) => keepLayerInside(l, worldSize(current.settings)));
});
