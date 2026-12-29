import { useState } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyCompilation } from "@/lib/crochet/compilation-result";
import { defaultProject } from "@/lib/crochet/defaults";
import type { CompileRequest, CompileResult } from "@/lib/crochet/pipeline";
import { adoptPattern } from "@/lib/crochet/recalculation";
import { physicalDimensions } from "@/lib/crochet/stitches";
import type { Project } from "@/lib/crochet/types";
import { useAutoCompile } from "./useAutoCompile";

const image = () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) });
const rasterize = vi.hoisted(() => vi.fn());
vi.mock("@/lib/crochet/render", () => ({ rasterize }));

interface Message {
  id: number;
  req: CompileRequest;
}
class FakeWorker {
  posted: Message[] = [];
  terminated = false;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(m: Message) {
    this.posted.push(m);
  }
  terminate() {
    this.terminated = true;
  }
  reply(id: number, result: CompileResult) {
    act(() => this.onmessage?.({ data: { id, result } }));
  }
  fail(id: number) {
    act(() => this.onmessage?.({ data: { id, error: "boom" } }));
  }
}
let worker: FakeWorker;
beforeEach(() => {
  vi.useFakeTimers();
  rasterize.mockReset().mockImplementation(async () => image());
  vi.stubGlobal("Worker", function () {
    worker = new FakeWorker();
    return worker;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const settings = { ...defaultProject().settings, cols: 10, rows: 10 };
const { cols, rows } = physicalDimensions(settings);
const result = (index: number): CompileResult => ({
  cells: new Array<number>(cols * rows).fill(index),
  palette: [
    [255, 255, 255],
    [255, 0, 0],
  ],
});
const unmade = (): Project => ({
  ...defaultProject(),
  settings,
  pattern: null,
  layers: [
    {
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
    },
  ],
  palette: [
    { id: "a", hex: "#ffffff", name: "Blanco" },
    { id: "b", hex: "#ff0000", name: "Rojo" },
  ],
  progress: { mode: "row", step: 1, position: 0 },
});
const made = (): Project => applyCompilation(unmade(), result(1), cols, rows);
const painted = (p: Project): Project => ({ ...p, pattern: { ...p.pattern!, edited: true } });
const options =
  (patch: Partial<Project["compile"]>) =>
  (p: Project): Project => ({ ...p, compile: { ...p.compile, ...patch } });

function mount(initial: Project, active = true) {
  const onReplaced = vi.fn();
  const view = renderHook(
    (props: { active: boolean }) => {
      const [project, update] = useState(initial);
      return {
        project,
        update,
        compile: useAutoCompile({ project, update, active: props.active, onReplaced }),
      };
    },
    { initialProps: { active } },
  );
  return {
    onReplaced,
    unmount: view.unmount,
    update: (fn: (p: Project) => Project) => view.result.current.update(fn),
    project: () => view.result.current.project,
    compile: () => view.result.current.compile,
    change: (fn: (p: Project) => Project) => act(() => view.result.current.update(fn)),
    enter: (value: boolean) => view.rerender({ active: value }),
  };
}
const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("useAutoCompile", () => {
  it("calcula el primer patrón sin preguntar ni decir qué cambió", async () => {
    const hook = mount(unmade());
    await tick();
    expect(worker.posted).toHaveLength(1);
    expect(worker.posted[0]!.req).toMatchObject({ cols, rows, opts: { autoPalette: false } });
    expect(hook.compile()).toMatchObject({ state: "working", changed: [], loss: null });
    worker.reply(1, result(0));
    expect(hook.project().pattern!.cells).toEqual(result(0).cells);
    expect(hook.compile().state).toBe("idle");
    expect(hook.onReplaced).toHaveBeenCalledTimes(1);
  });
  it("gana la petición más nueva aunque la vieja responda después", async () => {
    const hook = mount(made());
    hook.change(options({ colors: 4 }));
    await tick(300);
    hook.change(options({ colors: 8 }));
    await tick(300);
    worker.reply(2, result(0));
    worker.reply(1, result(1));
    expect(hook.project().pattern!.cells).toEqual(result(0).cells);
    expect(hook.onReplaced).toHaveBeenCalledTimes(1);
  });
  it("la respuesta vieja que llega primero no se aplica", async () => {
    const hook = mount(made());
    hook.change(options({ colors: 4 }));
    await tick(300);
    hook.change(options({ colors: 8 }));
    await tick(300);
    worker.reply(1, result(1));
    expect(hook.onReplaced).not.toHaveBeenCalled();
    worker.reply(2, result(0));
    expect(hook.project().pattern!.cells).toEqual(result(0).cells);
  });
  it("en Colores espera 300 ms tras el último ajuste", async () => {
    const hook = mount(made());
    await tick();
    hook.change(options({ brightness: 10 }));
    await tick(299);
    hook.change(options({ brightness: 20 }));
    await tick(299);
    expect(worker.posted).toHaveLength(0);
    await tick(1);
    expect(worker.posted).toHaveLength(1);
    expect(worker.posted[0]!.req.opts.brightness).toBe(20);
  });
  it("al entrar en Retoques o Tejer calcula solo si algo cambió", async () => {
    const hook = mount(made(), false);
    hook.enter(true);
    await tick(300);
    expect(worker.posted).toHaveLength(0);
    hook.enter(false);
    hook.change(options({ contrast: 5 }));
    await tick(1000);
    expect(worker.posted).toHaveLength(0);
    hook.enter(true);
    await tick();
    expect(worker.posted).toHaveLength(1);
  });
  it("con retoques no calcula hasta run()", async () => {
    const hook = mount(painted(made()));
    hook.change(options({ brightness: 10 }));
    await tick(1000);
    expect(worker.posted).toHaveLength(0);
    expect(hook.compile()).toMatchObject({ state: "ask", changed: ["adjustments"] });
    expect(hook.compile().loss).toContain("a mano");
    act(() => hook.compile().run());
    await tick();
    expect(hook.compile().state).toBe("working");
    worker.reply(1, result(0));
    expect(hook.project().pattern!.cells).toEqual(result(0).cells);
    expect(hook.compile().state).toBe("idle");
  });
  it("si falla, conserva el patrón y run() reintenta", async () => {
    const hook = mount(made());
    const before = hook.project().pattern;
    hook.change(options({ brightness: 10 }));
    await tick(300);
    worker.fail(1);
    await tick(1000);
    expect(worker.posted).toHaveLength(1);
    expect(hook.compile().state).toBe("error");
    expect(hook.project().pattern).toBe(before);
    act(() => hook.compile().run());
    await tick();
    expect(hook.compile().state).toBe("working");
    worker.reply(2, result(0));
    expect(hook.project().pattern!.cells).toEqual(result(0).cells);
  });
  it("un fallo al leer la foto o en el worker también deja reintentar", async () => {
    rasterize.mockRejectedValueOnce(new Error("rota"));
    const hook = mount(unmade());
    await tick();
    expect(hook.compile().state).toBe("error");
    act(() => hook.compile().run());
    await tick();
    act(() => worker.onerror?.());
    expect(hook.compile().state).toBe("error");
  });
  it("un retoque hecho mientras calcula no se pierde", async () => {
    const hook = mount(made());
    hook.change(options({ brightness: 10 }));
    await tick(300);
    hook.change(painted);
    const retouched = hook.project().pattern;
    worker.reply(1, result(0));
    expect(hook.project().pattern).toBe(retouched);
    expect(hook.compile().state).toBe("ask");
    expect(hook.onReplaced).not.toHaveBeenCalled();
  });
  it("si el retoque aún no se ha pintado en pantalla, no avisa de un patrón nuevo", async () => {
    const hook = mount(made());
    hook.change(options({ brightness: 10 }));
    await tick(300);
    // Edit and answer in the same turn: the hook has not rendered the edit yet.
    act(() => {
      hook.update(painted);
      worker.onmessage?.({ data: { id: 1, result: result(0) } });
    });
    expect(hook.project().pattern!.cells).toEqual(result(1).cells);
    expect(hook.onReplaced).not.toHaveBeenCalled();
    expect(hook.compile().state).toBe("ask");
  });
  it("si lo que aún no se ha pintado no es trabajo a mano, vuelve a calcular", async () => {
    const hook = mount(made());
    hook.change(options({ brightness: 10 }));
    await tick(300);
    act(() => {
      hook.update((p) => ({ ...p, palette: p.palette.map((c) => ({ ...c, name: "Granate" })) }));
      worker.onmessage?.({ data: { id: 1, result: result(0) } });
    });
    await tick(300);
    expect(worker.posted).toHaveLength(2);
  });
  it.each<[string, (p: Project) => Project]>([
    [
      "un hilo renombrado",
      (p) => ({ ...p, palette: p.palette.map((c) => ({ ...c, name: "Granate" })) }),
    ],
    ["el avance en Tejer", (p) => ({ ...p, progress: { ...p.progress, position: 3 } })],
    ["una nota", (p) => ({ ...p, lineNotes: { f0: { text: "Aumento" } } })],
  ])("no pisa %s hecho mientras calcula", async (_, edit) => {
    const hook = mount(made());
    hook.change(options({ brightness: 10 }));
    await tick(300);
    hook.change(edit);
    const edited = hook.project();
    worker.reply(1, result(0));
    expect(hook.project()).toBe(edited);
  });
  it("si descarta una respuesta y sigue sin trabajo a mano, vuelve a calcular", async () => {
    const hook = mount(unmade());
    await tick();
    hook.change((p) => ({ ...p, palette: p.palette.map((c) => ({ ...c, name: "Granate" })) }));
    worker.reply(1, result(0));
    expect(hook.project().pattern).toBeNull();
    await tick(300);
    expect(worker.posted).toHaveLength(2);
  });
  it("no envía la foto si el proyecto cambió mientras la leía", async () => {
    let read!: (value: ReturnType<typeof image>) => void;
    rasterize.mockImplementationOnce(() => new Promise((resolve) => (read = resolve)));
    const hook = mount(made());
    hook.change(options({ brightness: 10 }));
    await tick(300);
    hook.change(options({ brightness: 20 }));
    await tick(300);
    await act(async () => read(image()));
    expect(worker.posted.map((m) => m.req.opts.brightness)).toEqual([20]);
  });
  it("cambiar el número de colores saca paleta nueva esa vez", async () => {
    const hook = mount(made());
    hook.change(options({ colors: 4 }));
    await tick(300);
    expect(worker.posted[0]!.req.opts).toMatchObject({ colors: 4, autoPalette: true });
    expect(hook.project().compile.autoPalette).toBe(false);
    worker.reply(1, result(0));
    expect(hook.project().compile.autoPalette).toBe(false);
    hook.change(options({ brightness: 10 }));
    await tick(300);
    expect(worker.posted[1]!.req.opts.autoPalette).toBe(false);
  });
  it("cambiar a la vez el número de colores y el fondo también saca paleta nueva", async () => {
    const hook = mount(made());
    hook.change(options({ colors: 4, background: "#000000" }));
    await tick(300);
    expect(worker.posted[0]!.req.opts).toMatchObject({ colors: 4, autoPalette: true });
  });
  it("cambiar el fondo conserva los hilos", async () => {
    const hook = mount(made());
    hook.change(options({ background: "#000000" }));
    await tick(300);
    expect(worker.posted[0]!.req.opts.autoPalette).toBe(false);
  });
  it("avisa que también se pierden los hilos cambiados a mano si va a sacar colores nuevos", () => {
    const base = made();
    const hook = mount({ ...base, pattern: { ...base.pattern!, paletteEdited: true } });
    hook.change(options({ brightness: 10 }));
    expect(hook.compile().loss).toBeNull();
    hook.change(options({ colors: 4 }));
    expect(hook.compile().loss).toContain("hilos");
  });
  it("tras recalcular conservando los hilos, sigue avisando que se perderán", async () => {
    const base = made();
    const hook = mount({ ...base, pattern: { ...base.pattern!, paletteEdited: true } });
    hook.change(options({ brightness: 10 }));
    act(() => hook.compile().run());
    await tick();
    worker.reply(1, result(0));
    expect(hook.project().pattern!.paletteEdited).toBe(true);
    hook.change(options({ colors: 4 }));
    await tick(300);
    expect(hook.compile().state).toBe("ask");
    expect(hook.compile().loss).toContain("hilos");
    // With new colors from the photo there is nothing of the person's left.
    act(() => hook.compile().run());
    await tick();
    worker.reply(2, result(1));
    expect(hook.project().pattern!.paletteEdited).toBeUndefined();
  });
  it("junta en un aviso el avance, los hilos y la lectura que se perderán", () => {
    const base = made();
    const hook = mount({
      ...base,
      settings: { ...base.settings, reading: "zigzag" },
      pattern: { ...base.pattern!, paletteEdited: true },
      progress: { ...base.progress, position: 3 },
    });
    hook.change((p) => ({
      ...p,
      settings: { ...p.settings, stitch: "c2c", cols: 12 },
      compile: { ...p.compile, colors: 4 },
    }));
    expect(hook.compile().loss).toBe(
      [
        "Cambia el tamaño del patrón: el progreso de Tejer volverá al principio.",
        "Se cambiarán tus hilos por colores nuevos de la foto.",
        "Cambiará el orden en que lees las vueltas.",
      ].join("\n"),
    );
  });
  it("al salir detiene el worker y los relojes", async () => {
    const hook = mount(made());
    hook.change(options({ brightness: 10 }));
    hook.unmount();
    expect(worker.terminated).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("la lectura al recalcular", () => {
  const set =
    (patch: Partial<Project["settings"]>) =>
    (p: Project): Project => ({ ...p, settings: { ...p.settings, ...patch } });
  /** A pattern made with this stitch and reading. */
  const madeAs = (patch: Partial<Project["settings"]>) =>
    applyCompilation(set(patch)(unmade()), result(1), cols, rows);
  async function recalculated(hook: ReturnType<typeof mount>) {
    await tick(300);
    worker.reply(worker.posted.length, result(0));
    expect(hook.project().pattern!.cells).toEqual(result(0).cells);
    return hook.project().settings.reading;
  }

  it.each([
    ["sc", "zigzag", "c2c", "diagonal"],
    ["sc", "linear", "c2c", "diagonal"],
    ["c2c", "diagonal", "sc", "zigzag"],
    ["c2c", "linear", "sc", "linear"],
  ] as const)("de %s leído %s a %s queda %s", async (from, reading, to, after) => {
    const hook = mount(madeAs({ stitch: from, reading }));
    hook.change(set({ stitch: to }));
    expect(hook.project().settings.reading).toBe(reading);
    expect(await recalculated(hook)).toBe(after);
  });

  it("un patrón guardado sin madeFor ni madeWith pasa a diagonal con C2C", async () => {
    const saved = madeAs({ stitch: "sc", reading: "zigzag" });
    const { madeFor: _, madeWith: __, ...pattern } = saved.pattern!;
    const hook = mount(adoptPattern({ ...saved, pattern }));
    hook.change(set({ stitch: "c2c" }));
    act(() => hook.compile().run());
    expect(await recalculated(hook)).toBe("diagonal");
  });

  it.each([
    ["c2c", "zigzag"],
    ["sc", "diagonal"],
  ] as const)(
    "sin cambiar de %s, conserva la lectura %s elegida a mano",
    async (stitch, reading) => {
      const hook = mount(madeAs({ stitch, reading }));
      hook.change(options({ colors: 4 }));
      expect(await recalculated(hook)).toBe(reading);
    },
  );
});
