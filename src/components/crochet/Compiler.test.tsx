import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { physicalDimensions } from "@/lib/crochet/stitches";
import type { Project } from "@/lib/crochet/types";
import { Compiler } from "./Compiler";
import { useAutoCompile } from "./image/useAutoCompile";

vi.mock("./PatternCanvas", () => ({
  PatternCanvas: ({ onCell }: { onCell?: (i: number) => void }) => <button onClick={() => onCell?.(0)}>celda</button>,
}));
vi.mock("@/lib/crochet/render", () => ({ rasterize: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }) }));

let worker: { onmessage: ((e: { data: unknown }) => void) | null; posted: number; id: number };
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("Worker", function () {
    worker = { onmessage: null, posted: 0, id: 0 };
    return Object.assign(worker, { onerror: null, postMessage(sent: { id: number }) { worker.posted++; worker.id = sent.id; }, terminate() {} });
  });
  vi.spyOn(toast, "error").mockReturnValue(1);
  vi.spyOn(toast, "success").mockReturnValue(1);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

let current: Project;
function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  current = project;
  const update = (fn: (p: Project) => Project) => setProject((p) => fn(p));
  const shared = useAutoCompile({ project, update, active: false, onReplaced: () => {} });
  return <Compiler project={project} update={update} compile={shared} />;
}

const settings = { ...defaultProject().settings, cols: 10, rows: 10 };
const { cols, rows } = physicalDimensions(settings);
function project(): Project {
  return {
    ...defaultProject(), settings,
    layers: [{ id: "l", name: "x", src: "data:image/png;base64,AA==", naturalW: 1, naturalH: 1, x: 0, y: 0, scale: 1, rotation: 0,
      flipX: false, flipY: false, opacity: 1, crop: { x: 0, y: 0, w: 1, h: 1 }, visible: true }],
    palette: [{ id: "a", hex: "#ffffff", name: "Blanco" }, { id: "b", hex: "#ff0000", name: "Rojo" }],
    pattern: { cols, rows, cells: new Array<number>(cols * rows).fill(1) },
    progress: { mode: "row", step: 1, position: 4 },
  };
}
const paint = () => { fireEvent.click(screen.getByLabelText("Pincel")); fireEvent.click(screen.getByText("celda")); };
const compile = () => fireEvent.click(screen.getByText("Compilar patrón"));
const finish = () => act(() => worker.onmessage?.({ data: { id: worker.id, result: { cells: new Array<number>(cols * rows).fill(0), palette: [[255, 255, 255], [255, 0, 0]] } } }));

describe("Compiler", () => {
  it("asks before replacing stitches painted by hand, and keeps them if declined", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Harness initial={project()} />);
    paint();
    expect(current.pattern?.edited).toBe(true);
    compile();
    await act(async () => {});
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("a mano"));
    expect(worker.posted).toBe(0);
  });
  it("compiles without asking when nothing is lost, keeping the progress", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Harness initial={project()} />);
    compile();
    await waitFor(() => expect(worker.posted).toBe(1));
    finish();
    expect(confirm).not.toHaveBeenCalled();
    expect(current.pattern?.cells[0]).toBe(0);
    expect(current.progress.position).toBe(4);
  });
  it("does not overwrite stitches painted while it was compiling", async () => {
    render(<Harness initial={project()} />);
    compile();
    await waitFor(() => expect(worker.posted).toBe(1));
    paint();
    finish();
    expect(current.pattern?.cells.slice(0, 2)).toEqual([0, 1]);
  });
  it.each([
    ["keeps the note of hand-changed yarns when they are reused, even with another number of colors", false, true],
    ["drops the note of hand-changed yarns with a new palette from the photo", true, undefined],
  ])("%s", async (_, autoPalette, noted) => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const base = project();
    render(<Harness initial={{ ...base, compile: { ...base.compile, colors: 9, autoPalette }, pattern: { ...base.pattern!, paletteEdited: true } }} />);
    compile();
    await waitFor(() => expect(worker.posted).toBe(1));
    finish();
    expect(current.pattern?.paletteEdited).toBe(noted);
    // Solo una paleta nueva se lleva los hilos cambiados a mano.
    expect(confirm).toHaveBeenCalledTimes(autoPalette ? 1 : 0);
  });
  it.each([
    ["renaming", "Nombre del color 2", "Granate", { name: "Granate" }],
    ["recolouring", "Cambiar Rojo", "#800000", { hex: "#800000" }],
  ])("keeps undo and redo after %s a yarn", (_, label, value, expected) => {
    render(<Harness initial={project()} />);
    paint();
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.click(screen.getByLabelText("Deshacer"));
    expect(current.pattern?.cells[0]).toBe(1);
    expect(current.palette[1]).toMatchObject(expected);
    fireEvent.click(screen.getByLabelText("Rehacer"));
    expect(current.pattern?.cells[0]).toBe(0);
  });
  it("discards undo when a yarn is removed, because its indices no longer match", () => {
    render(<Harness initial={project()} />);
    paint();
    expect(screen.getByLabelText<HTMLButtonElement>("Deshacer").disabled).toBe(false);
    fireEvent.click(screen.getByLabelText("Eliminar Blanco"));
    expect(screen.getByLabelText<HTMLButtonElement>("Deshacer").disabled).toBe(true);
  });
  it("cleans stray stitches in one step that can be undone", () => {
    const initial = project();
    const cells = new Array<number>(cols * rows).fill(1);
    cells[cols + 1] = 0;
    render(<Harness initial={{ ...initial, pattern: { cols, rows, cells } }} />);
    fireEvent.click(screen.getByText("Limpiar puntos sueltos"));
    expect(current.pattern?.cells.every((c) => c === 1)).toBe(true);
    expect(current.pattern?.edited).toBe(true);
    expect(current.progress.position).toBe(4);
    expect(toast.success).toHaveBeenCalledWith("Se cambió el color de 1 punto");
    fireEvent.click(screen.getByLabelText("Deshacer"));
    expect(current.pattern?.cells).toEqual(cells);
  });
  it("cleans bigger groups only when asked to", () => {
    const cells = new Array<number>(cols * rows).fill(1);
    cells[0] = cells[1] = 0;
    render(<Harness initial={{ ...project(), pattern: { cols, rows, cells } }} />);
    vi.spyOn(toast, "info").mockReturnValue(1);
    fireEvent.click(screen.getByText("Limpiar puntos sueltos"));
    expect(toast.info).toHaveBeenCalled();
    expect(current.pattern?.cells).toBe(cells);
    expect(screen.getByLabelText<HTMLButtonElement>("Deshacer").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Tamaño máximo"), { target: { value: "2" } });
    fireEvent.click(screen.getByText("Limpiar puntos sueltos"));
    expect(current.pattern?.cells[0]).toBe(1);
  });
});
