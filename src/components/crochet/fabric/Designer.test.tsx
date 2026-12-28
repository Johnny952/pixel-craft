import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { expand } from "@/lib/crochet/fabric/expand";
import { circle, rect } from "@/lib/crochet/fabric/fixtures";
import { layoutFabric } from "@/lib/crochet/fabric/layout";
import type { Fabric, StitchId } from "@/lib/crochet/fabric/types";
import { fabricWarnings } from "@/lib/crochet/fabric/warnings";
import { stubCanvas } from "./canvas-stubs";
import { Designer } from "./Designer";

beforeEach(() => {
  stubCanvas();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let current: Fabric;
function Stateful({ initial }: { initial: Fabric }) {
  const [{ list, at }, set] = useState({ list: [initial], at: 0 });
  current = list[at]!;
  return (
    <Designer
      fabric={current}
      design={(fn) =>
        set((s) => {
          const next = fn(s.list[s.at]!);
          if (next === s.list[s.at]) return s;
          return { list: [...s.list.slice(0, s.at + 1), next], at: s.at + 1 };
        })
      }
      undo={() => set((s) => ({ ...s, at: Math.max(0, s.at - 1) }))}
      redo={() => set((s) => ({ ...s, at: Math.min(s.list.length - 1, s.at + 1) }))}
      canUndo={at > 0}
      canRedo={at < list.length - 1}
    />
  );
}
const setup = (initial: Fabric) => render(<Stateful initial={initial} />);

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const panel = () => screen.getByRole("region", { name: "Cambiar el tejido" });
const rows = () => within(screen.getByRole("list", { name: /^(Vueltas|Filas)$/ }));
const pickRound = (n: number) =>
  fireEvent.click(rows().getByRole("button", { name: new RegExp(`^(Vuelta|Fila) ${n}:`) }));
const repeats = () => screen.getByRole("spinbutton", { name: "Repeticiones" });
function setRepeatsTo(value: string) {
  fireEvent.change(repeats(), { target: { value } });
  fireEvent.blur(repeats());
}
const noSelection = () => screen.queryByText(/Toca un punto en el dibujo/);

function tap(round: number, position: number) {
  const canvas = screen.getByRole("img");
  const layout = layoutFabric(current, expand(current));
  const box = layout.boxes.find((b) => b.round === round && b.position === position)!;
  const rect = { left: -731, top: -212, width: 2400, height: 2400 };
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(rect as DOMRect);
  const at = {
    clientX: rect.left + ((box.foot[0] + box.head[0]) / 2 / layout.width) * rect.width,
    clientY: rect.top + ((box.foot[1] + box.head[1]) / 2 / layout.height) * rect.height,
  };
  fireEvent.pointerDown(canvas, at);
  fireEvent.pointerUp(canvas, at);
}

/** El tapete de ejemplo con otros valores en una vuelta. */
function doilyWith(round: number, change: Partial<Fabric["rounds"][number]>): Fabric {
  const f = sampleDoily();
  return { ...f, rounds: f.rounds.map((r, i) => (i === round ? { ...r, ...change } : r)) };
}
const loose = (): Fabric => doilyWith(5, { repeats: 25, changes: { "0": "medio" } });

describe("the rounds", () => {
  it("shows a round chosen in the list, warns when it ruffles and flattens it", () => {
    setup(sampleDoily());
    pickRound(6);
    expect(within(panel()).getByRole("heading", { name: "Vuelta 6" })).toBeInTheDocument();
    expect(within(panel()).getByText("alto + 2 cadenas")).toBeInTheDocument();
    expect(repeats()).toHaveValue(22);

    setRepeatsTo("25");
    expect(within(panel()).getByText("Se ondula: sobra 14 %")).toBeInTheDocument();
    expect(rows().getByText(/Se ondula: sobra 14 %/)).toBeInTheDocument();

    click("Dejar plana");
    expect(repeats()).toHaveValue(22);
    expect(within(panel()).queryByText(/Se ondula/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Dejar plana" })).toBeNull();
  });

  it("does not apply a number of repeats that is still being typed", () => {
    setup(loose());
    pickRound(6);
    fireEvent.change(repeats(), { target: { value: "2" } });
    expect(current.rounds[5]!.repeats).toBe(25);
    fireEvent.change(repeats(), { target: { value: "" } });
    fireEvent.blur(repeats());
    expect(repeats()).toHaveValue(25);
    expect(current.rounds[5]!.changes).toEqual({ "0": "medio" });
  });

  it("changes the repeats one at a time", () => {
    setup(sampleDoily());
    pickRound(6);
    click("Agregar una repetición");
    expect(repeats()).toHaveValue(23);
    click("Quitar una repetición");
    click("Quitar una repetición");
    expect(repeats()).toHaveValue(21);
  });

  it("says that a flat round is an estimate and marks the others with text", () => {
    setup(circle([["alto"], 12], [["alto"], 40]));
    expect(rows().getByText("✓ Plana (estimado)")).toBeInTheDocument();
    expect(rows().getByText(/Se ondula: sobra/)).toBeInTheDocument();
  });

  it("adds, duplicates and deletes rounds", () => {
    setup(circle([["alto"], 12], [["bajo"], 24]));
    click("Agregar vuelta");
    expect(current.rounds.map((r) => r.motif)).toEqual([["alto"], ["bajo"], ["bajo"]]);
    pickRound(1);
    click("Duplicar vuelta");
    expect(current.rounds.map((r) => r.repeats).slice(0, 2)).toEqual([12, 12]);
    pickRound(3);
    click("Eliminar vuelta");
    expect(current.rounds).toHaveLength(3);
    expect(noSelection()).toBeInTheDocument();
  });

  it("calls them rows in a rectangle", () => {
    setup(rect(20, [["alto"], 20]));
    click("Agregar fila");
    pickRound(2);
    expect(within(panel()).getByRole("heading", { name: "Fila 2" })).toBeInTheDocument();
    expect(panel().textContent).not.toMatch(/vuelta/i);
  });

  it("adjusts from a round outwards, leaving the flat ones alone", () => {
    const f = sampleDoily();
    const rounds = f.rounds.map((r, i) =>
      i === 5 || i === 7 ? { ...r, repeats: r.repeats * 2 } : r,
    );
    setup({ ...f, rounds });
    pickRound(6);
    click("Ajustar desde aquí hacia afuera");
    expect(current.rounds[5]!.repeats).toBe(22);
    expect(current.rounds[7]!.repeats).toBeLessThan(168);
    expect(current.rounds[6]).toBe(rounds[6]);
    expect(fabricWarnings(current)[7]).toEqual([]);
  });
});

describe("loose changes", () => {
  it("asks before flattening erases them", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const f = loose();
    setup(f);
    pickRound(6);
    click("Dejar plana");
    expect(confirm).toHaveBeenCalledWith("Se borrará 1 cambio suelto. ¿Continuar?");
    expect(current).toBe(f);
    confirm.mockReturnValue(true);
    click("Dejar plana");
    expect(current.rounds[5]).toMatchObject({ repeats: 22, changes: {} });
  });

  it("does not ask when changing the repeats by hand: it tells and can undo", () => {
    const confirm = vi.spyOn(window, "confirm");
    setup(loose());
    pickRound(6);
    setRepeatsTo("24");
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByText("Se borró 1 cambio suelto")).toBeInTheDocument();
    click("Deshacer el último cambio");
    expect(current.rounds[5]).toMatchObject({ repeats: 25, changes: { "0": "medio" } });
    expect(screen.queryByText("Se borró 1 cambio suelto")).toBeNull();
  });

  it("puts back only the stitch that causes a zone warning", () => {
    const f = circle([["alto"], 12], [["alto"], 24], [["alto"], 36]);
    f.rounds[2]!.changes = { "5": "abanico", "20": "medio" };
    const zones = fabricWarnings(f)[2]!.filter((w) => w.kind === "zone");
    expect(zones).toMatchObject([{ position: 5 }]);
    setup(f);
    pickRound(3);
    expect(within(panel()).getByText(/En esta zona se ondula/)).toBeInTheDocument();
    click(/^Volver al punto original/);
    expect(current.rounds[2]!.changes).toEqual({ "20": "medio" });
  });

  it("offers it too when a single change is what widens a small round", () => {
    const f = circle([["alto"], 6]);
    f.gaugeCm = 0.5;
    const flat = circle([["bajo"], 6]);
    flat.rounds[0]!.changes = { "2": "abanico" };
    expect(fabricWarnings({ ...flat, rounds: [{ ...flat.rounds[0]!, changes: {} }] })[0]).toEqual(
      [],
    );
    expect(fabricWarnings(flat)[0]).toMatchObject([{ kind: "width" }]);
    setup(flat);
    pickRound(1);
    click(/^Volver al punto original/);
    expect(current.rounds[0]!.changes).toEqual({});
  });
});

describe("a width warning that only loose changes cause", () => {
  function widened(): Fabric {
    const f = circle(...[6, 12, 18, 24, 30, 35].map((n): [StitchId[], number] => [["bajo"], n]));
    expect(fabricWarnings(f)[5]).toEqual([]);
    f.rounds[5]!.changes = { "3": "v", "20": "v" };
    expect(fabricWarnings(f)[5]!.map((w) => w.kind)).toContain("width");
    return f;
  }

  it("only offers going back to the original stitch", () => {
    setup(widened());
    pickRound(6);
    expect(screen.queryByRole("button", { name: "Dejar plana" })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: /^Volver al punto original/ })[0]!);
    expect(current.rounds[5]!.repeats).toBe(35);
    expect(Object.keys(current.rounds[5]!.changes)).toHaveLength(1);
  });

  it("does not offer to adjust outwards from it either", () => {
    const f = widened();
    f.rounds.push({ ...f.rounds[5]!, id: "outer", changes: {} });
    setup(f);
    pickRound(6);
    expect(screen.queryByRole("button", { name: /^Ajustar desde aquí/ })).toBeNull();
  });
});

describe("the notice", () => {
  const status = () => screen.getByRole("status");
  const full = () => {
    const f = sampleDoily();
    const last = f.rounds.at(-1)!;
    const more = Array.from({ length: 60 - f.rounds.length }, (_, i) => ({
      ...last,
      id: `extra-${i}`,
    }));
    return { ...f, rounds: [...f.rounds, ...more] };
  };

  it("appears in the half of the window away from the click, in one permanent region", () => {
    setup(full());
    const region = status();
    for (const [clientY, side] of [
      [window.innerHeight - 40, "top"],
      [40, "bottom"],
    ] as const) {
      const add = button("Agregar vuelta");
      fireEvent.pointerDown(add, { clientY });
      fireEvent.click(add);
      expect(status()).toBe(region);
      expect(region).toHaveTextContent("Un tejido puede tener hasta 60 vueltas");
      expect(region).toHaveAttribute("data-side", side);
    }
  });

  it("stays away from a control used with the keyboard", () => {
    setup(full());
    const add = button("Agregar vuelta");
    vi.spyOn(add, "getBoundingClientRect").mockReturnValue({
      top: window.innerHeight - 40,
      height: 30,
    } as DOMRect);
    fireEvent.keyDown(add, { key: "Enter" });
    fireEvent.click(add);
    expect(status()).toHaveAttribute("data-side", "top");
  });

  it("can be closed", () => {
    setup(full());
    click("Agregar vuelta");
    click("Cerrar el aviso");
    expect(status()).toBeEmptyDOMElement();
  });
});

describe("an edit that moves the progress back", () => {
  const at = (f: Fabric, round: number, done = 0): Fabric => ({
    ...f,
    progress: { mode: "stitch", round, done },
  });
  const status = () => screen.getByRole("status");

  it("says it, with undo, even without another notice", () => {
    setup(at(sampleDoily(), 7, 3));
    pickRound(3);
    click("Agregar una repetición");
    expect(status()).toHaveTextContent("El avance volvió al inicio de la vuelta 3");
    click("Deshacer el último cambio");
    expect(current.progress).toMatchObject({ round: 7, done: 3 });
  });

  it("adds it to what the notice already said", () => {
    setup(at(loose(), 7));
    pickRound(6);
    setRepeatsTo("24");
    expect(status()).toHaveTextContent(
      "Se borró 1 cambio suelto. El avance volvió al inicio de la vuelta 6",
    );
  });

  it("speaks of rows in a rectangle", () => {
    setup(at(rect(20, [["alto"], 20], [["alto"], 20]), 1, 4));
    pickRound(1);
    click("Agregar una repetición");
    expect(status()).toHaveTextContent("El avance volvió al inicio de la fila 1");
  });

  it("says nothing when the progress stays", () => {
    setup(at(sampleDoily(), 1, 3));
    pickRound(3);
    click("Agregar una repetición");
    expect(status()).toBeEmptyDOMElement();
  });

  it("does not name a round that is no longer there", () => {
    setup(at(circle([["alto"], 12], [["alto"], 24]), 2));
    pickRound(2);
    click("Eliminar vuelta");
    expect(status()).not.toHaveTextContent("El avance");
  });
});

describe("the zones that do not fit in the panel", () => {
  it.each([
    [4, "Y 1 aviso más en esta vuelta."],
    [5, "Y 2 avisos más en esta vuelta."],
  ])("are counted for %i zones", (n, text) => {
    const f = circle(...[12, 24, 36, 48, 60, 72].map((r): [StitchId[], number] => [["alto"], r]));
    f.rounds[5]!.changes = Object.fromEntries(
      Array.from({ length: n }, (_, i) => [String(5 + i * 14), "abanico"]),
    );
    setup(f);
    pickRound(6);
    expect(within(panel()).getByText(text)).toBeInTheDocument();
  });
});

describe("a number of repeats still being typed", () => {
  const type = (value: string) => {
    act(() => repeats().focus());
    fireEvent.change(repeats(), { target: { value } });
  };

  it("is applied to its round when a stitch of another one is tapped", () => {
    setup(sampleDoily());
    pickRound(3);
    type("30");
    tap(5, 4);
    expect(current.rounds[2]!.repeats).toBe(30);
    expect(current.rounds[5]!.repeats).toBe(22);
    expect(within(panel()).getByRole("heading")).toHaveTextContent("Vuelta 6");
    expect(screen.getByText(/^Punto 5:/)).toBeInTheDocument();
  });

  it("still tells what it erased, and undoes in one step", () => {
    setup(loose());
    pickRound(6);
    type("24");
    tap(2, 0);
    expect(current.rounds[5]).toMatchObject({ repeats: 24, changes: {} });
    expect(screen.getByText("Se borró 1 cambio suelto")).toBeInTheDocument();
    click("Deshacer el último cambio");
    expect(current.rounds[5]).toMatchObject({ repeats: 25, changes: { "0": "medio" } });
  });

  it("commits nothing when unchanged or after Escape", () => {
    const f = sampleDoily();
    setup(f);
    pickRound(3);
    type(String(f.rounds[2]!.repeats));
    tap(5, 4);
    expect(current).toBe(f);
    pickRound(3);
    type("30");
    fireEvent.keyDown(repeats(), { key: "Escape" });
    expect(repeats()).toHaveValue(f.rounds[2]!.repeats);
    tap(5, 4);
    expect(current).toBe(f);
  });
});

describe("changing stitches", () => {
  const picker = () => within(screen.getByRole("group", { name: "Puntos" }));
  const pick = (name: string) => fireEvent.click(picker().getByRole("button", { name }));
  const scope = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

  it("changes one stitch, each repeat or the whole round", () => {
    setup(sampleDoily());
    tap(5, 4);
    expect(within(panel()).getByText(/Punto 5/)).toBeInTheDocument();
    expect(picker().getByRole("button", { name: "cadena" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    pick("bajo");
    expect(current.rounds[5]!.changes).toEqual({ "4": "bajo" });
    scope("Cada repetición");
    pick("bajo con picot");
    expect(current.rounds[5]).toMatchObject({ motif: ["alto", "picot", "cadena"], changes: {} });
    scope("Toda la vuelta");
    pick("bajo");
    expect(current.rounds[5]).toMatchObject({ motif: ["bajo"], repeats: 66 });
  });

  it("only offers the whole round while no stitch is chosen", () => {
    setup(sampleDoily());
    pickRound(1);
    expect(screen.getByRole("radio", { name: "Solo uno" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Cada repetición" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Toda la vuelta" })).toBeChecked();
    pick("medio alto");
    expect(current.rounds[0]!.motif).toEqual(["medio"]);
  });

  it("adds, moves and removes stitches of the motif", () => {
    setup(sampleDoily());
    pickRound(7);
    const motif = () => current.rounds[6]!.motif;
    click("Mover antes el punto 3: alto");
    expect(motif()).toEqual(["pina", "alto", "cadena", "cadena"]);
    click("Mover después el punto 1: piña");
    expect(motif()).toEqual(["alto", "pina", "cadena", "cadena"]);
    click("Quitar el punto 2: piña");
    expect(motif()).toEqual(["alto", "cadena", "cadena"]);
    fireEvent.change(screen.getByRole("combobox", { name: "Agregar al motivo" }), {
      target: { value: "bajo" },
    });
    click("Agregar punto");
    expect(motif()).toEqual(["alto", "cadena", "cadena", "bajo"]);
  });

  it("explains why a change is not possible and leaves the design as it was", () => {
    const f = sampleDoily();
    setup(f);
    pickRound(6);
    click("Quitar el punto 1: alto");
    expect(
      screen.getByText("La vuelta necesita al menos un punto que se teja en la anterior"),
    ).toBeInTheDocument();
    expect(current).toBe(f);
  });

  it("deselects on a tap outside the fabric", () => {
    setup(sampleDoily());
    tap(5, 4);
    const canvas = screen.getByRole("img");
    fireEvent.pointerDown(canvas, { clientX: -730, clientY: -211 });
    fireEvent.pointerUp(canvas, { clientX: -730, clientY: -211 });
    expect(noSelection()).toBeInTheDocument();
  });
});

describe("a selection that no longer exists", () => {
  it("goes away when its stitch and then its round are removed", () => {
    setup(sampleDoily());
    tap(7, 70);
    expect(within(panel()).getByText(/Punto 71/)).toBeInTheDocument();
    setRepeatsTo("12");
    expect(within(panel()).queryByText(/Punto 71/)).toBeNull();
    click("Eliminar vuelta");
    expect(noSelection()).toBeInTheDocument();
    expect(current.rounds).toHaveLength(10);
    pickRound(8);
    expect(within(panel()).getByRole("heading", { name: "Vuelta 8" })).toBeInTheDocument();
  });

  it("goes away when undoing the round that was added", () => {
    setup(sampleDoily());
    click("Agregar vuelta");
    pickRound(12);
    tap(11, 3);
    click("Deshacer");
    expect(current.rounds).toHaveLength(11);
    expect(noSelection()).toBeInTheDocument();
    pickRound(11);
    expect(within(panel()).getByRole("heading", { name: "Vuelta 11" })).toBeInTheDocument();
  });
});

describe("undo and redo", () => {
  it("uses the keyboard, except inside a text field", () => {
    setup(sampleDoily());
    pickRound(6);
    setRepeatsTo("25");
    fireEvent.keyDown(repeats(), { key: "z", ctrlKey: true });
    expect(current.rounds[5]!.repeats).toBe(25);
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(current.rounds[5]!.repeats).toBe(22);
    fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });
    expect(current.rounds[5]!.repeats).toBe(25);
  });
});

describe("the yarn", () => {
  it("changes colour, stitch width and stitch height", () => {
    setup(sampleDoily());
    fireEvent.change(screen.getByLabelText("Color"), { target: { value: "#112233" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: /Ancho del punto/ }), {
      target: { value: "0.7" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: /Alto de tu punto/ }), {
      target: { value: "110" },
    });
    expect(current).toMatchObject({ color: "#112233", gaugeCm: 0.7, stitchHeight: 110 });
  });
});

it("shows a change in a design of 2,000 stitches without a node per stitch", () => {
  const stitches: [StitchId[], number][] = Array.from({ length: 25 }, () => [["alto"], 80]);
  setup(rect(80, ...stitches));
  pickRound(25);
  click("Agregar una repetición");
  expect(repeats()).toHaveValue(81);
  expect(document.querySelectorAll("*").length).toBeLessThan(1000);
});
