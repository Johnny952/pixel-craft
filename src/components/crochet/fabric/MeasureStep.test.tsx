import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { expand } from "@/lib/crochet/fabric/expand";
import { finishedSize } from "@/lib/crochet/fabric/layout";
import { stubCanvas } from "./canvas-stubs";
import { MeasureStep } from "./MeasureStep";

afterEach(cleanup);

function setup() {
  stubCanvas();
  const initial = sampleDoily();
  const state = { fabric: initial };
  function Harness() {
    const [fabric, set] = useState(initial);
    state.fabric = fabric;
    return (
      <MeasureStep fabric={fabric} expanded={expand(fabric)} design={(change) => set(change)} />
    );
  }
  render(<Harness />);
  return state;
}

const width = () => screen.getByRole("spinbutton", { name: /Ancho del punto/ });
const height = () => screen.getByRole("spinbutton", { name: /Alto de tu punto/ });
const type = (element: Element, value: string) =>
  act(() => void fireEvent.change(element, { target: { value } }));
const size = () => screen.getByLabelText("Medida final").textContent;

describe("Color y medida", () => {
  it("cambia color, ancho y alto del punto y actualiza la medida final", () => {
    const state = setup();
    const before = size();
    expect(before).toBe(finishedSize(state.fabric, expand(state.fabric)));
    type(screen.getByLabelText("Color"), "#112233");
    type(width(), "0.7");
    type(height(), "110");
    expect(state.fabric).toMatchObject({ color: "#112233", gaugeCm: 0.7, stitchHeight: 110 });
    expect(size()).toBe(finishedSize(state.fabric, expand(state.fabric)));
    expect(size()).not.toBe(before);
  });

  it("un ancho inválido no se guarda y conserva el anterior", () => {
    const state = setup();
    const before = state.fabric.gaugeCm;
    for (const bad of ["", "0", "7", "-1"]) {
      type(width(), bad);
      expect(state.fabric.gaugeCm).toBe(before);
    }
    type(width(), "");
    act(() => void fireEvent.blur(width()));
    expect(width()).toHaveValue(before);
    expect(state.fabric.gaugeCm).toBe(before);
  });
});
