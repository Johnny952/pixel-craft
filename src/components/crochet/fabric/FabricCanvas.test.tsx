import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sampleDoily } from "@/lib/crochet/fabric/edit";
import { expand } from "@/lib/crochet/fabric/expand";
import { layoutFabric } from "@/lib/crochet/fabric/layout";
import { currentStep } from "@/lib/crochet/fabric/steps";
import { fabricWarnings } from "@/lib/crochet/fabric/warnings";
import { stubCanvas } from "./canvas-stubs";
import { FabricCanvas } from "./FabricCanvas";

const fabric = sampleDoily();
const expanded = expand(fabric);
const warnings = fabricWarnings(fabric, expanded);
const l = layoutFabric(fabric, expanded);
const design = { fabric, expanded, warnings };

let contexts: ReturnType<typeof stubCanvas>;

beforeEach(() => {
  contexts = stubCanvas();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const base = () => screen.getByRole("img") as HTMLCanvasElement;
const basePaints = () => contexts.get(base())!.calls.length;
const overlay = () => [...contexts].find(([canvas]) => canvas !== base())![1].calls;

/** Un punto del tejido en la pantalla, con el dibujo ampliado cuatro veces y corrido. */
function onScreen(round: number, position: number) {
  const box = l.boxes.find((b) => b.round === round && b.position === position)!;
  const rect = { left: -731, top: -212, width: 2400, height: 2400 };
  vi.spyOn(base(), "getBoundingClientRect").mockReturnValue(rect as DOMRect);
  return {
    clientX: rect.left + ((box.foot[0] + box.head[0]) / 2 / l.width) * rect.width,
    clientY: rect.top + ((box.foot[1] + box.head[1]) / 2 / l.height) * rect.height,
  };
}

it("says what it shows", () => {
  render(<FabricCanvas {...design} />);
  expect(base().getAttribute("aria-label")).toBe(
    "Tapete de ejemplo: 11 vueltas, ≈ 18 cm de diámetro",
  );
  for (const name of ["Alejar", "Acercar", "Ver todo"]) screen.getByRole("button", { name });
});

it("selects the stitch under a tap, zoomed and moved", () => {
  const onSelect = vi.fn();
  render(<FabricCanvas {...design} onSelect={onSelect} />);
  const at = onScreen(6, 8);
  fireEvent.pointerDown(base(), at);
  fireEvent.pointerUp(base(), at);
  expect(onSelect.mock.calls).toEqual([[{ round: 6, position: 8 }]]);
});

it("clears the selection with a tap outside the fabric", () => {
  const onSelect = vi.fn();
  render(<FabricCanvas {...design} onSelect={onSelect} />);
  onScreen(0, 0);
  const corner = { clientX: -730, clientY: -211 };
  fireEvent.pointerDown(base(), corner);
  fireEvent.pointerUp(base(), corner);
  expect(onSelect.mock.calls).toEqual([[null]]);
});

it("does not select when dragging, even back to the start, or pinching", () => {
  const onSelect = vi.fn();
  render(<FabricCanvas {...design} onSelect={onSelect} />);
  const at = onScreen(6, 8);
  const away = { clientX: at.clientX + 40, clientY: at.clientY };
  fireEvent.pointerDown(base(), at);
  fireEvent.pointerUp(base(), away);
  fireEvent.pointerDown(base(), at);
  fireEvent.pointerMove(base(), away);
  fireEvent.pointerUp(base(), at);
  fireEvent.pointerDown(base(), at);
  fireEvent.pointerDown(base(), { ...away, isPrimary: false });
  fireEvent.pointerUp(base(), { ...away, isPrimary: false });
  fireEvent.pointerUp(base(), at);
  expect(onSelect).not.toHaveBeenCalled();
});

it("does not repaint the fabric when only the step or the progress changes", () => {
  const at = (done: number) => ({
    ...fabric,
    progress: { mode: "stitch", round: 2, done } as const,
  });
  const view = (f: ReturnType<typeof at>) => (
    <FabricCanvas {...design} fabric={f} step={currentStep(f, expanded)} />
  );
  const { rerender } = render(view(at(3)));
  const before = basePaints();
  const overlayBefore = overlay().length;
  expect(before).toBeGreaterThan(1000);
  rerender(view(at(4)));
  expect(overlay().length).toBeGreaterThan(overlayBefore);
  rerender(<FabricCanvas {...design} fabric={at(4)} selection={{ round: 1, position: 2 }} />);
  expect(basePaints()).toBe(before);
});

it("repaints the fabric when its yarn changes", () => {
  const { rerender } = render(<FabricCanvas {...design} />);
  const before = basePaints();
  rerender(<FabricCanvas {...design} fabric={{ ...fabric, color: "#224466" }} />);
  expect(basePaints()).toBeGreaterThan(before);
});

it("veils what is left only while working", () => {
  // El velo se recorta sobre lo ya tejido; terminado o sin tejer no hay velo.
  const veiled = () => overlay().some((c) => c.name === "fill");
  const { rerender } = render(<FabricCanvas {...design} />);
  expect(veiled()).toBe(false);
  rerender(<FabricCanvas {...design} step={null} />);
  expect(veiled()).toBe(false);
  // El anillo mágico no tiene puntos: todo queda pendiente.
  const start = { round: 0, from: 0, to: 1, positions: [], text: "Haz un anillo mágico" };
  rerender(<FabricCanvas {...design} step={start} />);
  expect(veiled()).toBe(true);
});

it("stays where a drag leaves it", async () => {
  // jsdom no mide: el dibujo es más grande que la ventana en la que se arrastra.
  const size = (name: "clientWidth" | "offsetWidth" | "clientHeight" | "offsetHeight") =>
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("react-transform-component") ? 2400 : 600;
    });
  for (const name of ["clientWidth", "offsetWidth", "clientHeight", "offsetHeight"] as const)
    size(name);
  const { container } = render(<FabricCanvas {...design} />);
  const content = container.querySelector<HTMLElement>(".react-transform-component")!;
  const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));
  await wait(50);
  const before = content.style.transform;
  fireEvent.mouseDown(base(), { clientX: 300, clientY: 300, buttons: 1 });
  for (const x of [280, 260, 240, 220]) {
    await wait(20);
    fireEvent.mouseMove(window, { clientX: x, clientY: 300, buttons: 1 });
  }
  const left = content.style.transform;
  expect(left).not.toBe(before);
  fireEvent.mouseUp(window, { clientX: 220, clientY: 300 });
  await wait(300);
  expect(content.style.transform).toBe(left);
});
