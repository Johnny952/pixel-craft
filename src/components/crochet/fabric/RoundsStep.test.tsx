import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { expand } from "@/lib/crochet/fabric/expand";
import { circle, rect } from "@/lib/crochet/fabric/fixtures";
import { layoutFabric } from "@/lib/crochet/fabric/layout";
import type { Fabric, StitchId } from "@/lib/crochet/fabric/types";
import { fabricWarnings } from "@/lib/crochet/fabric/warnings";
import { stubCanvas } from "./canvas-stubs";
import { RoundsStep } from "./RoundsStep";
import { useRoundEditor } from "./useRoundEditor";
import { useUndoKeys } from "./useUndoKeys";

const desk = window.matchMedia;
beforeEach(() => void stubCanvas());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.matchMedia = desk;
});

/** Las vueltas sobre un historial de verdad, con el router que necesita la hoja. */
async function setup(initial: Fabric = sampleDoily()) {
  const state = { fabric: initial };
  function Harness() {
    const [{ list, at }, set] = useState({ list: [initial], at: 0 });
    const fabric = list[at]!;
    state.fabric = fabric;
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
    useUndoKeys(
      () => set((s) => ({ ...s, at: Math.max(0, s.at - 1) })),
      () => set((s) => ({ ...s, at: Math.min(s.list.length - 1, s.at + 1) })),
    );
    return <RoundsStep editor={editor} fabric={fabric} />;
  }
  const router = createRouter({
    routeTree: createRootRoute({ component: Harness }),
    history: createMemoryHistory(),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole("button", { name: /(Vuelta|Fila) anterior/ });
  return state;
}

const click = (name: string | RegExp) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const tab = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole("tab", { name })));
const title = () => screen.getByRole("button", { name: /de \d+$/ }).textContent;
const goTo = async (n: number) => {
  while (!title()!.startsWith(`Vuelta ${n} `)) await click("Vuelta anterior");
};
const disabled = (name: string) =>
  (screen.getByRole("button", { name }) as HTMLButtonElement).disabled;

/** Una vuelta que se puede aplanar y que además ondula en un punto cambiado a mano. */
function wavyZone(): Fabric {
  const f = circle([["alto"], 12], [["alto"], 24], [["alto"], 50]);
  f.rounds[2]!.changes = { "5": "abanico", "20": "medio" };
  const kinds = fabricWarnings(f)[2]!.map((w) => w.kind);
  expect(kinds).toContain("zone");
  expect(kinds).toContain("width");
  return f;
}

describe("Vueltas en el celular", () => {
  beforeEach(() => {
    window.matchMedia = (query) => ({ ...desk(query), matches: true });
  });

  it("‹ › cambian de vuelta y se apagan en los extremos", async () => {
    await setup();
    expect(title()).toContain("Vuelta 11 de 11");
    expect(disabled("Vuelta siguiente")).toBe(true);
    await goTo(6);
    expect(title()).toContain("Vuelta 6 de 11");
    await click("Vuelta siguiente");
    expect(title()).toContain("Vuelta 7 de 11");
    await goTo(1);
    expect(disabled("Vuelta anterior")).toBe(true);
  });

  it("dice «Se ondula: sobra 14 %» y Dejar plana lo resuelve", async () => {
    const doily = sampleDoily();
    doily.rounds[7] = { ...doily.rounds[7]!, repeats: 96 };
    const state = await setup(doily);
    await goTo(8);
    expect(screen.getByText("Se ondula: sobra 14 %")).toBeTruthy();
    await click("Dejar plana");
    expect(state.fabric.rounds[7]!.repeats).toBe(84);
    expect(screen.queryByText("Se ondula: sobra 14 %")).toBeNull();
  });

  it("las tres pestañas reúnen sus controles", async () => {
    const state = await setup();
    await goTo(2);
    const round = () => state.fabric.rounds[1]!;

    // Punto
    const scope = screen.getByRole("combobox", { name: "En" }) as HTMLSelectElement;
    expect(scope.value).toBe("round");
    expect(screen.getByRole("button", { name: "Dejar plana" })).toBeTruthy();
    const stitches = within(screen.getByRole("group", { name: "Puntos" }));
    await act(async () => void fireEvent.click(stitches.getByRole("button", { name: "bajo" })));
    expect(round().motif).toEqual(["bajo"]);

    // Motivo
    await tab("Motivo");
    expect(screen.queryByRole("group", { name: "Puntos" })).toBeNull();
    await click("+ Punto");
    await act(
      async () =>
        void fireEvent.click(
          within(screen.getByRole("group", { name: "Puntos" })).getByRole("button", {
            name: "cadena",
          }),
        ),
    );
    expect(round().motif).toEqual(["bajo", "cadena"]);
    await click(/^2\. /);
    await click("← Mover");
    expect(round().motif).toEqual(["cadena", "bajo"]);
    await click("Mover →");
    expect(round().motif).toEqual(["bajo", "cadena"]);
    await click("Quitar");
    expect(round().motif).toEqual(["bajo"]);

    // Repeticiones
    await tab("Repeticiones");
    const field = screen.getByRole("textbox", { name: "Repeticiones" }) as HTMLInputElement;
    expect(field.inputMode).toBe("numeric");
    const n = round().repeats;
    await click("Agregar una repetición");
    expect(round().repeats).toBe(n + 1);
    await click("Quitar una repetición");
    expect(round().repeats).toBe(n);
    fireEvent.change(field, { target: { value: "20" } });
    await act(async () => void fireEvent.blur(field));
    expect(round().repeats).toBe(20);
    await click("Dejar plana");
    expect(round().repeats).not.toBe(20);
  });

  it("tocar «Vuelta 6 de 11» abre la lista", async () => {
    const state = await setup();
    await goTo(6);
    const open = () => click(/^Vuelta \d+ de \d+$/);
    await open();
    const sheet = () => within(screen.getByRole("dialog", { name: "Vueltas" }));
    expect(sheet().getAllByRole("listitem")).toHaveLength(11);
    expect(sheet().getByRole("button", { name: "Ajustar desde aquí hacia afuera" })).toBeTruthy();

    await act(
      async () => void fireEvent.click(sheet().getByRole("button", { name: /^Vuelta 3\b/ })),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(title()).toContain("Vuelta 3 de 11");

    await open();
    await act(async () => void fireEvent.click(sheet().getByRole("button", { name: "Agregar" })));
    expect(state.fabric.rounds).toHaveLength(12);
    expect(title()).toContain("Vuelta 12 de 12");

    await open();
    await act(async () => void fireEvent.click(sheet().getByRole("button", { name: "Duplicar" })));
    expect(state.fabric.rounds).toHaveLength(13);
    expect(title()).toContain("Vuelta 13 de 13");

    await open();
    await act(async () => void fireEvent.click(sheet().getByRole("button", { name: "Eliminar" })));
    expect(state.fabric.rounds).toHaveLength(12);
    expect(title()).toContain("Vuelta 12 de 12");
  });

  it("si la vuelta elegida desaparece al deshacer, queda otra elegida", async () => {
    const state = await setup();
    await click(/^Vuelta \d+ de \d+$/);
    await click("Eliminar");
    await click(/^Vuelta \d+ de \d+$/);
    await click("Agregar");
    await click(/^Vuelta \d+ de \d+$/);
    await click("Eliminar");
    await click("Deshacer el último cambio");
    expect(state.fabric.rounds).toHaveLength(11);
    expect(title()).toMatch(/^Vuelta \d+ de 11$/);
  });

  it("una edición que retrocede el avance avisa con Deshacer, sin preguntar", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const worked: Fabric = { ...sampleDoily(), progress: { mode: "round", round: 7, done: 0 } };
    const state = await setup(worked);
    await goTo(3);
    await tab("Repeticiones");
    await click("Agregar una repetición");
    expect(screen.getByText("El avance volvió al inicio de la vuelta 3")).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
    await click("Deshacer el último cambio");
    expect(state.fabric.rounds[2]!.repeats).toBe(36);
    expect(state.fabric.progress.round).toBe(7);
  });

  it("la lista muestra la vuelta elegida al abrirse", async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
      // Como Chrome: una promesa, que React no puede recibir como limpieza del efecto.
      return Promise.resolve();
    };
    try {
      await setup();
      await goTo(9);
      await click(/^Vuelta \d+ de \d+$/);
      const current = within(screen.getByRole("dialog")).getByRole("button", {
        name: /^Vuelta 9\b/,
      });
      expect(scrolled).toContain(current);
      await click("Cerrar");
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByRole("button", { name: /^Vuelta 9 de \d+$/ })).toBeTruthy();
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("con aviso de zona en una vuelta aplanable, devuelve el punto sin perder «Dejar plana»", async () => {
    const state = await setup(wavyZone());
    await goTo(3);
    for (const name of ["Punto", "Repeticiones"]) {
      await tab(name);
      expect(disabled("Dejar plana")).toBe(false);
      expect(disabled("Volver al punto original (punto 6)")).toBe(false);
    }
    await click("Volver al punto original (punto 6)");
    expect(state.fabric.rounds[2]!.changes).toEqual({ "20": "medio" });
    expect(state.fabric.rounds[2]!.repeats).toBe(50);
    expect(screen.queryByRole("button", { name: /^Volver al punto original/ })).toBeNull();
  });

  it("Ajustar también se ofrece en una vuelta que se puede restaurar", async () => {
    const doily = sampleDoily();
    doily.rounds[2] = { ...doily.rounds[2]!, changes: { "0": "abanico" } };
    await setup(doily);
    await goTo(3);
    expect(screen.getByRole("button", { name: "Volver al punto original (punto 1)" })).toBeTruthy();
    await click(/^Vuelta \d+ de \d+$/);
    const sheet = within(screen.getByRole("dialog", { name: "Vueltas" }));
    expect(sheet.getByRole("button", { name: "Ajustar desde aquí hacia afuera" })).toBeTruthy();
  });
});

const aside = () => screen.getByRole("complementary", { name: "Cambiar la vuelta" });
const rows = () => within(screen.getByRole("list", { name: /^(Vueltas|Filas)$/ }));
const pickRound = (n: number) =>
  act(async () => {
    fireEvent.click(rows().getByRole("button", { name: new RegExp(`^(Vuelta|Fila) ${n}:`) }));
  });
const heading = () => within(aside()).getByRole("heading", { name: / de \d+$/ }).textContent;
const repeats = () => screen.getByRole("textbox", { name: "Repeticiones" });
async function setRepeatsTo(value: string) {
  await act(async () => void fireEvent.change(repeats(), { target: { value } }));
  await act(async () => void fireEvent.blur(repeats()));
}
const scope = () => screen.getByRole("combobox", { name: "En" });
const chooseScope = (value: "round" | "repeat" | "one") =>
  act(async () => void fireEvent.change(scope(), { target: { value } }));
const soloUno = () =>
  within(scope()).getByRole("option", { name: "solo uno" }) as HTMLOptionElement;
const picker = () => within(screen.getByRole("group", { name: "Puntos" }));
const pick = (name: string) =>
  act(async () => void fireEvent.click(picker().getByRole("button", { name })));
const status = () => screen.getByRole("status");
const press = (element: Element | Document, init: KeyboardEventInit) =>
  act(async () => void fireEvent.keyDown(element, init));

async function tap(current: Fabric, round: number, position: number) {
  const canvas = screen.getByRole("img");
  const layout = layoutFabric(current, expand(current));
  const box = layout.boxes.find((b) => b.round === round && b.position === position)!;
  const rect = { left: -731, top: -212, width: 2400, height: 2400 };
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(rect as DOMRect);
  const at = {
    clientX: rect.left + ((box.foot[0] + box.head[0]) / 2 / layout.width) * rect.width,
    clientY: rect.top + ((box.foot[1] + box.head[1]) / 2 / layout.height) * rect.height,
  };
  await act(async () => {
    fireEvent.pointerDown(canvas, at);
    fireEvent.pointerUp(canvas, at);
  });
}

/** El tapete de ejemplo con otros valores en una vuelta. */
function doilyWith(round: number, change: Partial<Fabric["rounds"][number]>): Fabric {
  const f = sampleDoily();
  return { ...f, rounds: f.rounds.map((r, i) => (i === round ? { ...r, ...change } : r)) };
}
const loose = (): Fabric => doilyWith(5, { repeats: 25, changes: { "0": "medio" } });

describe("Vueltas en el escritorio", () => {
  it("la lista, el punto, el motivo y las repeticiones se ven a la vez, sin pestañas", async () => {
    await setup();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(rows().getAllByRole("button")).toHaveLength(11);
    for (const name of ["Lista de vueltas", "Punto", "Motivo", "Repeticiones"])
      expect(within(aside()).getByRole("region", { name })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Dejar plana" })).toHaveLength(1);
    expect(heading()).toBe("Vuelta 11 de 11");
    await click("Vuelta anterior");
    expect(heading()).toBe("Vuelta 10 de 11");
  });

  it("la lista sigue a la vuelta elegida, sin devolverle nada a React", async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
      return Promise.resolve() as unknown as void;
    };
    try {
      await setup();
      await click("Vuelta anterior");
      expect(scrolled.at(-1)).toBe(rows().getByRole("button", { name: /^Vuelta 10:/ }));
      cleanup();
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("shows a round chosen in the list, warns when it ruffles and flattens it", async () => {
    await setup();
    await pickRound(6);
    expect(heading()).toBe("Vuelta 6 de 11");
    expect(rows().getByRole("button", { name: /^Vuelta 6:/ })).toHaveTextContent(
      "alto + 2 cadenas",
    );
    expect(repeats()).toHaveValue("22");

    await setRepeatsTo("25");
    expect(within(aside()).getAllByText("Se ondula: sobra 14 %")).toHaveLength(2);
    expect(rows().getByText(/Se ondula: sobra 14 %/)).toBeTruthy();

    await click("Dejar plana");
    expect(repeats()).toHaveValue("22");
    expect(within(aside()).queryByText(/Se ondula/)).toBeNull();
    expect(disabled("Dejar plana")).toBe(true);
  });

  it("does not apply a number of repeats that is still being typed", async () => {
    const state = await setup(loose());
    await pickRound(6);
    await act(async () => void fireEvent.change(repeats(), { target: { value: "2" } }));
    expect(state.fabric.rounds[5]!.repeats).toBe(25);
    await setRepeatsTo("");
    expect(repeats()).toHaveValue("25");
    expect(state.fabric.rounds[5]!.changes).toEqual({ "0": "medio" });
  });

  it("changes the repeats one at a time", async () => {
    await setup();
    await pickRound(6);
    await click("Agregar una repetición");
    expect(repeats()).toHaveValue("23");
    await click("Quitar una repetición");
    await click("Quitar una repetición");
    expect(repeats()).toHaveValue("21");
  });

  it("says that a flat round is an estimate and marks the others with text", async () => {
    await setup(circle([["alto"], 12], [["alto"], 40]));
    expect(rows().getByText(/Se ondula: sobra/)).toBeTruthy();
    await pickRound(1);
    expect(within(aside()).getByText("✓ Plana (estimado)")).toBeTruthy();
  });

  it("adds, duplicates and deletes rounds", async () => {
    const state = await setup(circle([["alto"], 12], [["bajo"], 24]));
    await click("Agregar");
    expect(state.fabric.rounds.map((r) => r.motif)).toEqual([["alto"], ["bajo"], ["bajo"]]);
    await pickRound(1);
    await click("Duplicar");
    expect(state.fabric.rounds.map((r) => r.repeats).slice(0, 2)).toEqual([12, 12]);
    await pickRound(3);
    await click("Eliminar");
    expect(state.fabric.rounds).toHaveLength(3);
    // Igual que en el celular: al eliminar queda elegida la anterior.
    expect(heading()).toBe("Vuelta 2 de 3");
  });

  it("calls them rows in a rectangle", async () => {
    await setup(rect(20, [["alto"], 20]));
    await click("Agregar");
    await pickRound(2);
    expect(heading()).toBe("Fila 2 de 2");
    expect(aside().textContent).not.toMatch(/vuelta/i);
  });

  it("adjusts from a round outwards, leaving the flat ones alone", async () => {
    const f = sampleDoily();
    const rounds = f.rounds.map((r, i) =>
      i === 5 || i === 7 ? { ...r, repeats: r.repeats * 2 } : r,
    );
    const state = await setup({ ...f, rounds });
    await pickRound(6);
    await click("Ajustar desde aquí hacia afuera");
    expect(state.fabric.rounds[5]!.repeats).toBe(22);
    expect(state.fabric.rounds[7]!.repeats).toBeLessThan(168);
    expect(state.fabric.rounds[6]).toBe(rounds[6]);
    expect(fabricWarnings(state.fabric)[7]).toEqual([]);
  });

  it("asks before flattening erases loose changes", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const f = loose();
    const state = await setup(f);
    await pickRound(6);
    await click("Dejar plana");
    expect(confirm).toHaveBeenCalledWith("Se borrará 1 cambio suelto. ¿Continuar?");
    expect(state.fabric).toBe(f);
    confirm.mockReturnValue(true);
    await click("Dejar plana");
    expect(state.fabric.rounds[5]).toMatchObject({ repeats: 22, changes: {} });
  });

  it("does not ask when changing the repeats by hand: it tells and can undo", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const state = await setup(loose());
    await pickRound(6);
    await setRepeatsTo("24");
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByText("Se borró 1 cambio suelto")).toBeTruthy();
    await click("Deshacer el último cambio");
    expect(state.fabric.rounds[5]).toMatchObject({ repeats: 25, changes: { "0": "medio" } });
    expect(screen.queryByText("Se borró 1 cambio suelto")).toBeNull();
  });

  it("puts back only the stitch that causes a zone warning", async () => {
    const f = circle([["alto"], 12], [["alto"], 24], [["alto"], 36]);
    f.rounds[2]!.changes = { "5": "abanico", "20": "medio" };
    const zones = fabricWarnings(f)[2]!.filter((w) => w.kind === "zone");
    expect(zones).toMatchObject([{ position: 5 }]);
    const state = await setup(f);
    await pickRound(3);
    expect(within(aside()).getAllByText(/En esta zona se ondula/).length).toBeGreaterThan(0);
    await click("Volver al punto original (punto 6)");
    expect(state.fabric.rounds[2]!.changes).toEqual({ "20": "medio" });
  });

  it("on a round that can also be flattened, puts back only the point of the zone warning", async () => {
    const state = await setup(wavyZone());
    await pickRound(3);
    expect(disabled("Dejar plana")).toBe(false);
    await click("Volver al punto original (punto 6)");
    expect(state.fabric.rounds[2]!.changes).toEqual({ "20": "medio" });
    expect(state.fabric.rounds[2]!.repeats).toBe(50);
  });

  it("gives each zone warning its own way back, with its point", async () => {
    const f = wavyZone();
    f.rounds[2]!.changes = { "5": "abanico", "30": "abanico" };
    expect(fabricWarnings(f)[2]!.filter((w) => w.kind === "zone")).toMatchObject([
      { position: 5 },
      { position: 30 },
    ]);
    const state = await setup(f);
    await pickRound(3);
    expect(disabled("Volver al punto original (punto 6)")).toBe(false);
    await click("Volver al punto original (punto 31)");
    expect(state.fabric.rounds[2]!.changes).toEqual({ "5": "abanico" });
    expect(screen.queryByRole("button", { name: "Volver al punto original" })).toBeNull();
  });

  it("offers it too when a single change is what widens a small round", async () => {
    const f = circle([["alto"], 6]);
    f.gaugeCm = 0.5;
    const flat = circle([["bajo"], 6]);
    flat.rounds[0]!.changes = { "2": "abanico" };
    expect(fabricWarnings({ ...flat, rounds: [{ ...flat.rounds[0]!, changes: {} }] })[0]).toEqual(
      [],
    );
    expect(fabricWarnings(flat)[0]).toMatchObject([{ kind: "width" }]);
    const state = await setup(flat);
    await click("Volver al punto original");
    expect(state.fabric.rounds[0]!.changes).toEqual({});
  });

  it("only offers going back when loose changes alone widen the round", async () => {
    const f = circle(...[6, 12, 18, 24, 30, 35].map((n): [StitchId[], number] => [["bajo"], n]));
    expect(fabricWarnings(f)[5]).toEqual([]);
    f.rounds[5]!.changes = { "3": "v", "20": "v" };
    expect(fabricWarnings(f)[5]!.map((w) => w.kind)).toContain("width");
    const state = await setup(f);
    await pickRound(6);
    expect(screen.queryByRole("button", { name: "Dejar plana" })).toBeNull();
    await click("Volver al punto original (punto 4)");
    expect(state.fabric.rounds[5]!.repeats).toBe(35);
    expect(Object.keys(state.fabric.rounds[5]!.changes)).toHaveLength(1);
  });

  describe("el aviso", () => {
    const full = () => {
      const f = sampleDoily();
      const last = f.rounds.at(-1)!;
      const more = Array.from({ length: 60 - f.rounds.length }, (_, i) => ({
        ...last,
        id: `extra-${i}`,
      }));
      return { ...f, rounds: [...f.rounds, ...more] };
    };

    it("sale en una sola región fija, fuera de lo que se desliza, y se puede cerrar", async () => {
      await setup(full());
      const region = status();
      expect(region.closest(".rounds-scrollable")).toBeNull();
      await click("Agregar");
      expect(status()).toBe(region);
      expect(region.textContent).toContain("Un tejido puede tener hasta 60 vueltas");
      await click("Cerrar el aviso");
      expect(status().textContent).toBe("");
    });
  });

  describe("an edit that moves the progress back", () => {
    const at = (f: Fabric, round: number, done = 0): Fabric => ({
      ...f,
      progress: { mode: "stitch", round, done },
    });

    it("says it, with undo, even without another notice", async () => {
      const state = await setup(at(sampleDoily(), 7, 3));
      await pickRound(3);
      await click("Agregar una repetición");
      expect(status().textContent).toContain("El avance volvió al inicio de la vuelta 3");
      await click("Deshacer el último cambio");
      expect(state.fabric.progress).toMatchObject({ round: 7, done: 3 });
    });

    it("adds it to what the notice already said", async () => {
      await setup(at(loose(), 7));
      await pickRound(6);
      await setRepeatsTo("24");
      expect(status().textContent).toContain(
        "Se borró 1 cambio suelto. El avance volvió al inicio de la vuelta 6",
      );
    });

    it("speaks of rows in a rectangle", async () => {
      await setup(at(rect(20, [["alto"], 20], [["alto"], 20]), 1, 4));
      await pickRound(1);
      await click("Agregar una repetición");
      expect(status().textContent).toContain("El avance volvió al inicio de la fila 1");
    });

    it("says nothing when the progress stays", async () => {
      await setup(at(sampleDoily(), 1, 3));
      await pickRound(3);
      await click("Agregar una repetición");
      expect(status().textContent).toBe("");
    });

    it("does not name a round that is no longer there", async () => {
      await setup(at(circle([["alto"], 12], [["alto"], 24]), 2));
      await pickRound(2);
      await click("Eliminar");
      expect(status().textContent).not.toContain("El avance");
    });
  });

  it.each([
    [4, "Y 1 aviso más en esta vuelta."],
    [5, "Y 2 avisos más en esta vuelta."],
  ])("counts the zone warnings that do not fit, for %i zones", async (n, text) => {
    const f = circle(...[12, 24, 36, 48, 60, 72].map((r): [StitchId[], number] => [["alto"], r]));
    f.rounds[5]!.changes = Object.fromEntries(
      Array.from({ length: n }, (_, i) => [String(5 + i * 14), "abanico"]),
    );
    await setup(f);
    await pickRound(6);
    expect(within(aside()).getByText(text)).toBeTruthy();
  });

  describe("a number of repeats still being typed", () => {
    const type = async (value: string) => {
      await act(async () => repeats().focus());
      await act(async () => void fireEvent.change(repeats(), { target: { value } }));
    };

    it("is applied to its round when a stitch of another one is tapped", async () => {
      const state = await setup();
      await pickRound(3);
      await type("30");
      await tap(state.fabric, 5, 4);
      expect(state.fabric.rounds[2]!.repeats).toBe(30);
      expect(state.fabric.rounds[5]!.repeats).toBe(22);
      expect(heading()).toBe("Vuelta 6 de 11");
      expect(soloUno().disabled).toBe(false);
    });

    it("still tells what it erased, and undoes in one step", async () => {
      const state = await setup(loose());
      await pickRound(6);
      await type("24");
      await tap(state.fabric, 2, 0);
      expect(state.fabric.rounds[5]).toMatchObject({ repeats: 24, changes: {} });
      expect(screen.getByText("Se borró 1 cambio suelto")).toBeTruthy();
      await click("Deshacer el último cambio");
      expect(state.fabric.rounds[5]).toMatchObject({ repeats: 25, changes: { "0": "medio" } });
    });

    it("commits nothing when unchanged or after Escape", async () => {
      const f = sampleDoily();
      const state = await setup(f);
      await pickRound(3);
      await type(String(f.rounds[2]!.repeats));
      await tap(f, 5, 4);
      expect(state.fabric).toBe(f);
      await pickRound(3);
      await type("30");
      await press(repeats(), { key: "Escape" });
      expect(repeats()).toHaveValue(String(f.rounds[2]!.repeats));
      await tap(f, 5, 4);
      expect(state.fabric).toBe(f);
    });
  });

  describe("changing stitches", () => {
    it("changes one stitch, each repeat or the whole round", async () => {
      const state = await setup();
      await tap(state.fabric, 5, 4);
      expect(picker().getByRole("button", { name: "cadena" }).getAttribute("aria-pressed")).toBe(
        "true",
      );
      await pick("bajo");
      expect(state.fabric.rounds[5]!.changes).toEqual({ "4": "bajo" });
      await chooseScope("repeat");
      await pick("bajo con picot");
      expect(state.fabric.rounds[5]).toMatchObject({
        motif: ["alto", "picot", "cadena"],
        changes: {},
      });
      await chooseScope("round");
      await pick("bajo");
      expect(state.fabric.rounds[5]).toMatchObject({ motif: ["bajo"], repeats: 66 });
    });

    it("only offers the whole round while no stitch is chosen", async () => {
      const state = await setup();
      await pickRound(1);
      expect(soloUno().disabled).toBe(true);
      expect(
        (within(scope()).getByRole("option", { name: "cada repetición" }) as HTMLOptionElement)
          .disabled,
      ).toBe(true);
      expect((scope() as HTMLSelectElement).value).toBe("round");
      await pick("medio alto");
      expect(state.fabric.rounds[0]!.motif).toEqual(["medio"]);
    });

    it("adds, moves and removes stitches of the motif", async () => {
      const state = await setup();
      await pickRound(7);
      const motif = () => state.fabric.rounds[6]!.motif;
      await click("3. alto");
      await click("← Mover");
      expect(motif()).toEqual(["pina", "alto", "cadena", "cadena"]);
      await click("1. piña");
      await click("Mover →");
      expect(motif()).toEqual(["alto", "pina", "cadena", "cadena"]);
      await click("Quitar");
      expect(motif()).toEqual(["alto", "cadena", "cadena"]);
      await click("+ Punto");
      const adding = within(screen.getByRole("region", { name: "Motivo" }));
      await act(async () => void fireEvent.click(adding.getByRole("button", { name: "bajo" })));
      expect(motif()).toEqual(["alto", "cadena", "cadena", "bajo"]);
    });

    it("explains why a change is not possible and leaves the design as it was", async () => {
      const f = sampleDoily();
      const state = await setup(f);
      await pickRound(6);
      await click("1. alto");
      await click("Quitar");
      expect(
        screen.getByText("La vuelta necesita al menos un punto que se teja en la anterior"),
      ).toBeTruthy();
      expect(state.fabric).toBe(f);
    });

    it("deselects on a tap outside the fabric", async () => {
      const state = await setup();
      await tap(state.fabric, 5, 4);
      const canvas = screen.getByRole("img");
      await act(async () => {
        fireEvent.pointerDown(canvas, { clientX: -730, clientY: -211 });
        fireEvent.pointerUp(canvas, { clientX: -730, clientY: -211 });
      });
      expect(soloUno().disabled).toBe(true);
    });
  });

  describe("a selection that no longer exists", () => {
    it("goes away when its stitch and then its round are removed", async () => {
      const state = await setup();
      await tap(state.fabric, 7, 70);
      expect(soloUno().disabled).toBe(false);
      await setRepeatsTo("12");
      expect(soloUno().disabled).toBe(true);
      await click("Eliminar");
      expect(state.fabric.rounds).toHaveLength(10);
      expect(soloUno().disabled).toBe(true);
      await pickRound(8);
      expect(heading()).toBe("Vuelta 8 de 10");
    });

    it("goes away when undoing the round that was added", async () => {
      const state = await setup();
      await click("Agregar");
      await pickRound(12);
      await tap(state.fabric, 11, 3);
      // El botón «Deshacer» es de la barra de arriba; aquí, su atajo.
      await press(document.body, { key: "z", ctrlKey: true });
      expect(state.fabric.rounds).toHaveLength(11);
      expect(soloUno().disabled).toBe(true);
      await pickRound(11);
      expect(heading()).toBe("Vuelta 11 de 11");
    });
  });

  it("undoes and redoes with the keyboard, except inside a text field", async () => {
    const state = await setup();
    await pickRound(6);
    await setRepeatsTo("25");
    await press(repeats(), { key: "z", ctrlKey: true });
    expect(state.fabric.rounds[5]!.repeats).toBe(25);
    await press(document.body, { key: "z", ctrlKey: true });
    expect(state.fabric.rounds[5]!.repeats).toBe(22);
    await press(document.body, { key: "Z", ctrlKey: true, shiftKey: true });
    expect(state.fabric.rounds[5]!.repeats).toBe(25);
  });

  it("2.000 puntos: cambiar uno tarda menos de 300 ms", async () => {
    const stitches: [StitchId[], number][] = Array.from({ length: 25 }, () => [["alto"], 80]);
    const state = await setup(rect(80, ...stitches));
    await tap(state.fabric, 24, 0);
    const button = picker().getByRole("button", { name: "bajo" });
    const start = performance.now();
    await act(async () => void fireEvent.click(button));
    expect(performance.now() - start).toBeLessThan(300);
    expect(state.fabric.rounds[24]!.changes).toEqual({ "0": "bajo" });
    // Sin un nodo por punto.
    expect(document.querySelectorAll("*").length).toBeLessThan(1000);
  });
});
