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
import type { Fabric } from "@/lib/crochet/fabric/types";
import { stubCanvas } from "./canvas-stubs";
import { RoundsStep } from "./RoundsStep";
import { useRoundEditor } from "./useRoundEditor";

beforeEach(() => void stubCanvas());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
    return <RoundsStep editor={editor} fabric={fabric} />;
  }
  const router = createRouter({
    routeTree: createRootRoute({ component: Harness }),
    history: createMemoryHistory(),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole("button", { name: /de \d+$/ });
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

describe("Vueltas", () => {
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

  it("Ajustar también se ofrece en una vuelta que se puede restaurar", async () => {
    const doily = sampleDoily();
    doily.rounds[2] = { ...doily.rounds[2]!, changes: { "0": "abanico" } };
    await setup(doily);
    await goTo(3);
    expect(screen.getByRole("button", { name: "Volver al punto original" })).toBeTruthy();
    await click(/^Vuelta \d+ de \d+$/);
    const sheet = within(screen.getByRole("dialog", { name: "Vueltas" }));
    expect(sheet.getByRole("button", { name: "Ajustar desde aquí hacia afuera" })).toBeTruthy();
  });
});
