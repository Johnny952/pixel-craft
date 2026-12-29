import { useState } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { sampleDoily, setMotif } from "@/lib/crochet/fabric/edit";
import { circle } from "@/lib/crochet/fabric/fixtures";
import type { Fabric, StitchId } from "@/lib/crochet/fabric/types";
import { fabricWarnings } from "@/lib/crochet/fabric/warnings";
import { useRoundEditor } from "./useRoundEditor";

afterEach(cleanup);

/** El editor sobre un historial de verdad, para que deshacer funcione. */
function setup(initial: Fabric) {
  return renderHook(() => {
    const [{ list, at }, set] = useState({ list: [initial], at: 0 });
    const fabric = list[at]!;
    const editor = useRoundEditor({
      fabric,
      design: (change) =>
        set((s) => {
          const next = change(s.list[s.at]!);
          if (next === s.list[s.at]) return s;
          return { list: [...s.list.slice(0, s.at + 1), next], at: s.at + 1 };
        }),
      undo: () => set((s) => ({ ...s, at: Math.max(0, s.at - 1) })),
    });
    return { fabric, editor };
  }).result;
}

describe("useRoundEditor", () => {
  it("cada alcance cambia lo suyo", () => {
    const result = setup(sampleDoily());
    const sixth = () => result.current.fabric.rounds[5]!;
    act(() => result.current.editor.choose(5, 4));
    expect(result.current.editor.selection).toEqual({ round: 5, position: 4 });
    expect(result.current.editor.scope).toBe("one");
    act(() => result.current.editor.setStitch("bajo"));
    expect(sixth().changes).toEqual({ "4": "bajo" });

    act(() => result.current.editor.setScope("repeat"));
    act(() => result.current.editor.setStitch("picot"));
    expect(sixth()).toMatchObject({
      motif: ["alto", "picot", "cadena"],
      repeats: 22,
      changes: {},
    });

    act(() => result.current.editor.setScope("round"));
    act(() => result.current.editor.setStitch("bajo"));
    expect(sixth()).toMatchObject({ motif: ["bajo"], repeats: 66 });
  });

  it("borrar la vuelta elegida elige la anterior", () => {
    const f = sampleDoily();
    const result = setup(f);
    act(() => result.current.editor.choose(5));
    act(() => result.current.editor.deleteRound());
    expect(result.current.fabric.rounds).toHaveLength(10);
    expect(result.current.editor.index).toBe(4);
    expect(result.current.editor.round).toBe(f.rounds[4]);
    expect(result.current.editor.position).toBeNull();
    expect(result.current.editor.notice?.text).toBe("Se eliminó la vuelta 6");

    // La primera no tiene anterior: queda la que pasa a ser primera.
    act(() => result.current.editor.choose(0));
    act(() => result.current.editor.deleteRound());
    expect(result.current.editor.index).toBe(0);
    expect(result.current.editor.round).toBe(f.rounds[1]);
  });

  it("una edición que retrocede el avance avisa y se deshace", () => {
    const f: Fabric = { ...sampleDoily(), progress: { mode: "stitch", round: 7, done: 3 } };
    const result = setup(f);
    act(() => result.current.editor.choose(2));
    act(() => result.current.editor.setRepeats(f.rounds[2]!.repeats + 1));
    expect(result.current.fabric.progress).toMatchObject({ round: 2, done: 0 });
    expect(result.current.editor.notice?.text).toBe("El avance volvió al inicio de la vuelta 3");
    act(() => result.current.editor.notice!.undo!());
    expect(result.current.fabric.progress).toEqual(f.progress);
    expect(result.current.editor.notice).toBeNull();
  });

  it("una edición rechazada explica la razón y no cambia nada", () => {
    const f = sampleDoily();
    const motif: StitchId[] = ["cadena", "cadena"];
    const refused = setMotif(f, 5, motif);
    if (refused.ok) throw new Error("se esperaba un rechazo");
    const result = setup(f);
    act(() => result.current.editor.choose(5));
    act(() => result.current.editor.setMotif(motif));
    expect(result.current.editor.notice?.text).toBe(refused.reason);
    expect(result.current.editor.notice?.undo).toBeUndefined();
    expect(result.current.fabric).toBe(f);
  });

  it("el alcance «solo uno» no pasa a otra vuelta", () => {
    const result = setup(sampleDoily());
    act(() => result.current.editor.choose(5, 4));
    act(() => result.current.editor.setScope("one"));
    act(() => result.current.editor.choose(2));
    expect(result.current.editor.scope).toBe("round");
    act(() => result.current.editor.setStitch("medio"));
    expect(result.current.fabric.rounds[2]).toMatchObject({ motif: ["medio"], changes: {} });
  });

  it("vuelve al punto original que causa el aviso", () => {
    const f = circle([["alto"], 12], [["alto"], 24], [["alto"], 36]);
    f.rounds[2]!.changes = { "5": "abanico", "20": "medio" };
    expect(fabricWarnings(f)[2]!).toContainEqual(
      expect.objectContaining({ kind: "zone", position: 5 }),
    );
    const result = setup(f);
    act(() => result.current.editor.choose(2));
    act(() => result.current.editor.restore());
    expect(result.current.fabric.rounds[2]!.changes).toEqual({ "20": "medio" });
  });
});
