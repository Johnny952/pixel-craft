import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { StartStep } from "./StartStep";

afterEach(cleanup);

function setup(fabric: Fabric | null) {
  const onCreate = vi.fn<(f: Fabric) => void>();
  render(<StartStep fabric={fabric} onCreate={onCreate} />);
  return onCreate;
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("Inicio", () => {
  it("elige forma, punto y tamaño, y Crear entrega el tejido", () => {
    const onCreate = setup(null);
    fireEvent.click(screen.getByRole("radio", { name: "Rectángulo" }));
    const stitches = within(screen.getByRole("group", { name: "Puntos" }));
    fireEvent.click(stitches.getByRole("button", { name: "bajo" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /Filas/ }), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: /Ancho/ }), {
      target: { value: "20" },
    });
    click("Crear tejido");
    const made = onCreate.mock.calls[0]![0];
    expect(made.shape).toBe("rectangle");
    expect(made.foundation).toBe(20);
    expect(made.rounds).toHaveLength(3);
    expect(made.rounds[0]!.motif).toEqual(["bajo"]);
  });

  it("en un tejido empezado muestra cómo empezó y ofrece crear otro", () => {
    const fabric = sampleDoily();
    const before = structuredClone(fabric);
    const onCreate = setup(fabric);
    expect(screen.getByText("Círculo")).toBeTruthy();
    expect(screen.getByText("alto")).toBeTruthy();
    expect(screen.getByText("11 vueltas")).toBeTruthy();
    for (const role of ["radio", "spinbutton", "textbox", "combobox", "group"])
      expect(screen.queryByRole(role)).toBeNull();

    click("Crear otro tejido");
    click("Crear tejido");
    expect(onCreate).toHaveBeenCalledOnce();
    expect(fabric).toEqual(before);
  });
});
