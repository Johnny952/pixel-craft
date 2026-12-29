import { useState } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import type { Project } from "@/lib/crochet/types";
import { useRetouch } from "./useRetouch";

afterEach(cleanup);

function made(): Project {
  return {
    ...defaultProject(),
    palette: [
      { id: "a", name: "Blanco", hex: "#ffffff" },
      { id: "b", name: "Rojo", hex: "#ff0000" },
    ],
    pattern: { cols: 10, rows: 10, cells: new Array<number>(100).fill(0), edited: false },
  };
}
function mount(initial = made()) {
  return renderHook(() => {
    const [project, setProject] = useState(initial);
    const retouch = useRetouch({ project, update: (fn) => setProject((p) => fn(p)) });
    return { project, retouch };
  }).result;
}
type Result = ReturnType<typeof mount>;
const stroke = (result: Result, cells: number[], color = 1) =>
  act(() => {
    const { retouch } = result.current;
    retouch.begin();
    for (const cell of cells) retouch.paint(cell, color);
    retouch.commit();
  });

describe("useRetouch", () => {
  it("el trazo vive aparte del proyecto hasta commit, y cancel lo tira", () => {
    const result = mount();
    act(() => {
      result.current.retouch.begin();
      result.current.retouch.paint(3, 1);
    });
    expect(result.current.retouch.stroke?.get(3)).toBe(1);
    expect(result.current.project.pattern!.cells[3]).toBe(0);
    act(() => result.current.retouch.cancel());
    expect(result.current.retouch.stroke).toBeNull();
    expect(result.current.project.pattern!.cells[3]).toBe(0);
    expect(result.current.retouch.canUndo).toBe(false);
  });

  it("un trazo entero es un solo deshacer", () => {
    const result = mount();
    stroke(result, [1, 2, 3]);
    expect(result.current.project.pattern!.cells.slice(0, 5)).toEqual([0, 1, 1, 1, 0]);
    act(() => result.current.retouch.undo());
    expect(result.current.project.pattern!.cells.slice(0, 5)).toEqual([0, 0, 0, 0, 0]);
    expect(result.current.retouch.canUndo).toBe(false);
    act(() => result.current.retouch.redo());
    expect(result.current.project.pattern!.cells.slice(0, 5)).toEqual([0, 1, 1, 1, 0]);
    expect(result.current.retouch.canRedo).toBe(false);
  });

  it("un trazo que no cambia nada no deja paso", () => {
    const result = mount();
    stroke(result, [1, 2], 0);
    expect(result.current.retouch.canUndo).toBe(false);
    expect(result.current.project.pattern!.edited).toBe(false);
  });

  it("deshacer devuelve celdas, paleta y las marcas edited y paletteEdited", () => {
    const initial = made();
    const result = mount(initial);
    act(() =>
      result.current.retouch.record((p) => ({
        ...p,
        palette: p.palette.slice(0, 1),
        pattern: { ...p.pattern!, cells: p.pattern!.cells.map(() => -1), paletteEdited: true },
      })),
    );
    stroke(result, [0], 0);
    expect(result.current.project.pattern).toMatchObject({ edited: true, paletteEdited: true });
    act(() => result.current.retouch.undo());
    act(() => result.current.retouch.undo());
    expect(result.current.project.palette).toEqual(initial.palette);
    expect(result.current.project.pattern).toEqual(initial.pattern);
  });

  it("guarda 60 pasos", () => {
    const result = mount();
    for (let i = 0; i < 61; i++) stroke(result, [i]);
    let steps = 0;
    while (result.current.retouch.canUndo && steps < 100) {
      act(() => result.current.retouch.undo());
      steps++;
    }
    expect(steps).toBe(60);
    expect(result.current.project.pattern!.cells.filter((c) => c === 1)).toHaveLength(1);
  });

  it("un cambio nuevo olvida lo rehecho, y clear vacía la historia", () => {
    const result = mount();
    stroke(result, [1]);
    act(() => result.current.retouch.undo());
    expect(result.current.retouch.canRedo).toBe(true);
    stroke(result, [2]);
    expect(result.current.retouch.canRedo).toBe(false);
    act(() => result.current.retouch.clear());
    expect(result.current.retouch.canUndo).toBe(false);
  });
});
