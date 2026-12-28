import { describe, expect, it } from "vitest";
import { expand } from "./expand";
import { circle, DOILY, rect } from "./fixtures";
import {
  currentStep,
  motifText,
  moveStep,
  rewindProgress,
  roundAtoms,
  setMode,
  type Step,
} from "./steps";
import type { Fabric, FabricProgress, StepMode, StitchId } from "./types";

const atoms = (f: Fabric, r: number) => roundAtoms(f, expand(f), r);
const texts = (f: Fabric, r: number) => atoms(f, r).map((a) => a.text);

/** Los textos de una vuelta, avanzando con `moveStep`. */
function walk(f: Fabric, mode: StepMode, round: number): string[] {
  const e = expand(f);
  let at: Fabric = { ...f, progress: { mode, round, done: 0 } };
  const out: string[] = [];
  for (let step = currentStep(at, e); step?.round === round; step = currentStep(at, e)) {
    out.push(step.text);
    at = { ...at, progress: moveStep(at, e, 1) };
  }
  return out;
}

const at = (f: Fabric, round: number, done: number, mode: StepMode = "stitch"): Fabric => ({
  ...f,
  progress: { mode, round, done },
});

describe("roundAtoms", () => {
  it("spells out the first round", () => {
    const t = texts(circle([["alto"], 12]), 0);
    expect(t).toHaveLength(14);
    expect(t.slice(0, 3)).toEqual([
      "Haz un anillo mágico",
      "3 cadenas para subir (cuentan como el primer alto)",
      "alto en el anillo",
    ]);
    expect(t.at(-1)).toBe("Cierra con punto raso en la 3.ª cadena de subir");
  });

  it("tells what to skip", () => {
    const t = texts(circle([["alto"], 36], [["abanico"], 9]), 1);
    expect(t.slice(0, 3)).toEqual([
      "3 cadenas para subir",
      "salta 2 contando el del cierre; abanico en el siguiente",
      "salta 3; abanico en el siguiente",
    ]);
    expect(t.at(-1)).toBe("Salta 1; cierra con punto raso en el primer punto");
  });

  it("says where the first stitch goes after chains that do not count", () => {
    const c = texts(circle([["bajo"], 12], [["bajo"], 12]), 1);
    expect(c.slice(0, 3)).toEqual([
      "1 cadena para subir",
      "bajo en el mismo punto del cierre",
      "bajo en el siguiente punto",
    ]);
    const r = texts(rect(12, [["bajo"], 12], [["bajo"], 12]), 1);
    expect(r.slice(0, 3)).toEqual([
      "1 cadena para subir",
      "bajo en el primer punto",
      "bajo en el siguiente punto",
    ]);
    // Sin cadenas de subir, el sitio es el mismo.
    expect(texts(circle([["bajo"], 12], [["raso"], 12]), 1)[0]).toBe(
      "raso en el mismo punto del cierre",
    );
  });

  it("keeps the wording of a first row and of a row that skips", () => {
    expect(texts(rect(12, [["bajo"], 12]), 0)[2]).toBe("bajo en el siguiente punto");
    expect(texts(rect(36, [["alto"], 36], [["abanico"], 9]), 1)[1]).toBe(
      "salta 2; abanico en el siguiente",
    );
  });

  it("counts from the closing stitch when the round below starts with chains", () => {
    // Los lugares son cadena, alto, cadena, alto…: se cierra en el primer alto.
    const f = circle([["cadena", "alto"], 6], [["bajo"], 6]);
    expect(texts(f, 1)[1]).toBe("bajo en el mismo punto del cierre");
  });

  it("works into an arc", () => {
    const f = circle([["alto", "cadena", "cadena"], 1], [["alto"], 3]);
    expect(texts(f, 1).slice(1, 3)).toEqual(["alto en el arco", "alto en el mismo arco"]);
  });

  it("slip stitches up to a replaced stitch that is further on", () => {
    const f = circle([["alto"], 36], [["alto"], 9]);
    expect(texts(f, 1)[0]).toBe(
      "punto raso hasta el 3.º punto; 3 cadenas para subir (cuentan como el primer alto)",
    );
  });

  it("works the leading chains of a circle right before joining", () => {
    const a = atoms(circle([["cadena", "alto"], 12]), 0);
    expect(a[1]).toMatchObject({ kind: "climb", positions: [1] });
    expect(a.at(-2)).toMatchObject({ kind: "work", positions: [0], text: "cadena" });
    expect(a.at(-1)!.kind).toBe("join");
  });

  it("names the arc when the chains replace a stitch that goes into one", () => {
    const climb = "punto raso hasta el arco; 3 cadenas para subir (cuentan como el primer alto)";
    const arc = ["alto", "cadena", "cadena"] satisfies StitchId[];
    expect(texts(circle([arc, 1], [["alto"], 1]), 1)[0]).toBe(climb);
    expect(texts(circle([[...arc, "alto"], 1], [["alto"], 1]), 1)[0]).toBe(climb);
    expect(texts(circle([["cadena", "alto"], 6], [["alto"], 12]), 1)[0]).toBe(climb);
  });

  it("adds the leading chains of a row to the climbing ones", () => {
    // Base de 5 para 5 repeticiones: el primer alto cae en el primer lugar, sin saltos.
    const f = rect(5, [["cadena", "alto"], 5]);
    expect(atoms(f, 0).slice(0, 2)).toEqual([
      { kind: "start", positions: [], text: "Teje 5 cadenas" },
      {
        kind: "climb",
        positions: [0, 1],
        text: "4 cadenas para subir (cuentan como el primer alto y 1 cadena)",
      },
    ]);
    // Con base de 10, el primer alto se salta un lugar.
    expect(texts(rect(10, [["cadena", "alto"], 5]), 0)[1]).toBe(
      "punto raso hasta el 2.º punto; 4 cadenas para subir (cuentan como el primer alto y 1 cadena)",
    );
    const bajo = atoms(rect(10, [["cadena", "bajo"], 5]), 0)[1];
    expect(bajo).toMatchObject({ positions: [0], text: "2 cadenas para subir" });
  });

  it("turns the work after every row but the last", () => {
    const f = rect(10, [["bajo"], 10], [["bajo"], 10]);
    expect(atoms(f, 0).at(-1)).toEqual({ kind: "turn", positions: [], text: "Gira la labor" });
    expect(atoms(f, 1)[0]).toMatchObject({ kind: "climb", text: "1 cadena para subir" });
    expect(atoms(f, 1).at(-1)!.kind).toBe("work");
  });

  it("starts the closing step by saying what is left over", () => {
    const f = rect(10, [["abanico"], 1], [["bajo"], 1]);
    expect(texts(f, 0).at(-1)).toBe("Salta 4; gira la labor");
  });

  it("does not climb for a slip stitch", () => {
    const t = atoms(circle([["raso"], 6]), 0).map((a) => a.kind);
    expect(t.slice(0, 2)).toEqual(["start", "work"]);
  });

  it("covers every position of the doily exactly once", () => {
    const f = circle(...DOILY);
    const e = expand(f);
    for (const [r, round] of e.entries()) {
      const positions = roundAtoms(f, e, r).flatMap((a) => a.positions);
      expect(positions.sort((a, b) => a - b)).toEqual(round.stitches.map((_, i) => i));
    }
  });
});

describe("steps", () => {
  it("groups increases", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    expect(walk(f, "group", 1).slice(0, 3)).toEqual([
      "3 cadenas para subir (cuentan como el primer alto)",
      "alto en el mismo punto",
      "2 altos en el siguiente punto",
    ]);
  });

  it("groups stitches that go one in each place", () => {
    const f = circle([["bajo"], 12], [["bajo"], 12]);
    expect(walk(f, "group", 1)).toContain(
      "12 bajos, uno en cada punto, empezando en el mismo del cierre",
    );
    expect(walk(circle([["alto"], 12]), "group", 0)).toContain("11 altos en el anillo");
  });

  it("says where a first group starts", () => {
    const double = circle([["bajo"], 6], [["bajo"], 12]);
    expect(walk(double, "group", 1).slice(1, 3)).toEqual([
      "2 bajos en el mismo punto del cierre",
      "2 bajos en el siguiente punto",
    ]);
    const row = rect(6, [["bajo"], 6], [["bajo"], 12]);
    expect(walk(row, "group", 1)[1]).toBe("2 bajos en el primer punto");
    const even = rect(12, [["bajo"], 12], [["bajo"], 12]);
    expect(walk(even, "group", 1)[1]).toBe("12 bajos, uno en cada punto, empezando en el primero");
    expect(walk(even, "group", 0)[2]).toBe("12 bajos, uno en cada punto");
  });

  it("says what a first group skips", () => {
    const f = circle([["bajo"], 12], [["bajo"], 4]);
    expect(walk(f, "group", 1)[1]).toBe("salta 1 contando el del cierre; bajo en el siguiente");
    const spread = circle([["alto"], 36], [["bajo", "bajo", "abanico"], 12]);
    expect(walk(spread, "group", 1)[1]).toBe(
      "2 bajos, uno en cada punto, empezando en el mismo del cierre",
    );
  });

  it("groups neighbouring chains", () => {
    const f = circle([["alto", "cadena", "cadena"], 6]);
    expect(walk(f, "group", 0)).toContain("2 cadenas");
    expect(walk(f, "stitch", 0)).toContain("cadena");
  });

  it.each<[string, Fabric, number, string]>([
    ["a circle", circle(...DOILY), 5, "Vuelta 6: 22 × (alto, 2 cadenas)"],
    ["a single stitch", circle(...DOILY), 0, "Vuelta 1: 12 altos"],
    ["a row", rect(10, [["bajo"], 10]), 0, "Fila 1: 10 bajos"],
  ])("sums up a round of %s", (_, f, round, text) => {
    expect(walk(f, "round", round)).toEqual([text]);
  });

  it("counts the changes of a round", () => {
    const f = circle([["alto"], 12]);
    f.rounds[0]!.changes = { "3": "bajo" };
    expect(walk(f, "round", 0)).toEqual(["Vuelta 1: 12 altos · 1 punto cambiado"]);
    f.rounds[0]!.changes["4"] = "bajo";
    expect(walk(f, "round", 0)).toEqual(["Vuelta 1: 12 altos · 2 puntos cambiados"]);
  });

  it.each<StepMode>(["round", "group", "stitch"])("walks the doily both ways by %s", (mode) => {
    const f = circle(...DOILY);
    const e = expand(f);
    let progress: FabricProgress = { mode, round: 0, done: 0 };
    const forward: Step[] = [];
    let step: Step | null;
    while ((step = currentStep({ ...f, progress }, e))) {
      forward.push(step);
      progress = moveStep({ ...f, progress }, e, 1);
    }
    expect(progress).toEqual({ mode, round: 11, done: 0 });
    expect(moveStep({ ...f, progress }, e, 1)).toEqual(progress);

    const backward: (Step | null)[] = [];
    for (let i = 0; i < forward.length; i++) {
      progress = moveStep({ ...f, progress }, e, -1);
      backward.push(currentStep({ ...f, progress }, e));
    }
    expect(backward.reverse()).toEqual(forward);
    expect(progress).toEqual({ mode, round: 0, done: 0 });
    expect(moveStep({ ...f, progress }, e, -1)).toEqual(progress);
  });

  it("moves to the start of the step that holds the progress when the mode changes", () => {
    const f = at(circle([["alto"], 12]), 0, 5);
    const e = expand(f);
    expect(setMode(f, e, "group")).toEqual({ mode: "group", round: 0, done: 2 });
    expect(setMode(f, e, "round")).toEqual({ mode: "round", round: 0, done: 0 });
    expect(setMode(at(f, 1, 0), e, "group")).toEqual({ mode: "group", round: 1, done: 0 });
  });

  it("clamps progress that runs past the end of a round", () => {
    const f = at(circle([["alto"], 12]), 0, 999);
    const e = expand(f);
    expect(currentStep(f, e)).toMatchObject({ from: 13, to: 14 });
    expect(moveStep(f, e, 1)).toEqual({ mode: "stitch", round: 1, done: 0 });
    expect(moveStep(f, e, -1)).toEqual({ mode: "stitch", round: 0, done: 12 });
    expect(setMode(f, e, "stitch").done).toBe(13);
  });
});

describe("rewindProgress", () => {
  const plain = () => circle(...DOILY);
  const edit = (round: number, motif: StitchId[] = ["doble"]) => {
    const f = plain();
    f.rounds[round]!.motif = motif;
    return f;
  };
  const before = at(plain(), 5, 4, "group");

  it("goes back to the first changed round that was already worked", () => {
    expect(rewindProgress(before, edit(3))).toEqual({ mode: "group", round: 3, done: 0 });
    expect(rewindProgress(before, edit(5))).toEqual({ mode: "group", round: 5, done: 0 });
    const repeats = plain();
    repeats.rounds[2]!.repeats = 40;
    expect(rewindProgress(before, repeats).round).toBe(2);
    const changes = plain();
    changes.rounds[1]!.changes = { "0": "bajo" };
    expect(rewindProgress(before, changes).round).toBe(1);
  });

  it("keeps the progress when the change is further on", () => {
    expect(rewindProgress(before, edit(7))).toEqual(before.progress);
    expect(rewindProgress(at(plain(), 5, 0), edit(5))).toEqual(at(plain(), 5, 0).progress);
  });

  it("keeps the progress when only the looks change", () => {
    const after = { ...plain(), name: "Otro", color: "#000000", gaugeCm: 1, stitchHeight: 120 };
    expect(rewindProgress(before, after)).toEqual(before.progress);
  });

  it("starts over when the base of a rectangle changes", () => {
    const f = at(rect(10, [["bajo"], 10], [["bajo"], 10]), 1, 3);
    expect(rewindProgress(f, { ...f, foundation: 12 })).toEqual({
      mode: "stitch",
      round: 0,
      done: 0,
    });
  });

  it("leaves a finished fabric at the start of a new round", () => {
    const done = at(plain(), 11, 0);
    const longer = circle(...DOILY, [["bajo"], 120]);
    expect(rewindProgress(done, longer)).toEqual({ mode: "stitch", round: 11, done: 0 });
  });
});

describe("motifText", () => {
  it.each<[StitchId[], string]>([
    [["alto"], "alto"],
    [["alto", "cadena", "cadena"], "alto + 2 cadenas"],
    [["pina", "cadena", "alto", "cadena"], "piña + cadena + alto + cadena"],
  ])("writes %j", (motif, text) => {
    expect(motifText(motif)).toBe(text);
  });
});
