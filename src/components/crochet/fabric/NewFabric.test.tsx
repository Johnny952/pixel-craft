import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { NewFabric } from "./NewFabric";

afterEach(cleanup);

function setup() {
  const onCreate = vi.fn<(f: Fabric) => void>();
  render(<NewFabric onCreate={onCreate} />);
  return { onCreate, made: () => onCreate.mock.calls[0]![0] };
}
const create = () => fireEvent.click(screen.getByRole("button", { name: "Crear tejido" }));
const type = (name: RegExp, value: string) =>
  fireEvent.change(screen.getByRole("spinbutton", { name }), { target: { value } });

describe("a new fabric", () => {
  it("creates a circle of six rounds with the initial values", () => {
    const { made } = setup();
    create();
    expect(made().shape).toBe("circle");
    expect(made().rounds.map((r) => [r.motif, r.repeats])).toEqual(
      [12, 24, 36, 48, 60, 72].map((n) => [["alto"], n]),
    );
  });

  it("asks for the width only in rectangles", () => {
    const { made } = setup();
    expect(screen.queryByRole("spinbutton", { name: /Ancho/ })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Rectángulo" }));
    expect(screen.getByRole("spinbutton", { name: /Ancho/ })).toHaveValue(30);
    expect(screen.getByRole("spinbutton", { name: /Filas/ })).toHaveValue(6);
    type(/Ancho/, "20");
    type(/Filas/, "3");
    create();
    expect(made()).toMatchObject({ shape: "rectangle", foundation: 20 });
    expect(made().rounds.map((r) => r.repeats)).toEqual([20, 20, 20]);
  });

  it("starts with the chosen stitch, among those that hold to the round below", () => {
    const { made } = setup();
    expect(screen.queryByRole("button", { name: "cadena" })).toBeNull();
    expect(screen.queryByRole("button", { name: "picot" })).toBeNull();
    expect(screen.getByRole("button", { name: "alto" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "bajo" }));
    create();
    expect(made().rounds[0]!.motif).toEqual(["bajo"]);
  });

  it("says so when fewer rounds fit than those asked for", () => {
    const { made } = setup();
    fireEvent.click(screen.getByRole("radio", { name: "Rectángulo" }));
    type(/Ancho/, "1000");
    type(/Filas/, "60");
    expect(screen.getByText(/Solo caben \d+ filas/)).toBeInTheDocument();
    create();
    expect(made().rounds.length).toBeLessThan(60);
  });

  it("opens the sample doily", () => {
    const { made } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Abrir el tapete de ejemplo" }));
    expect(made().name).toBe("Tapete de ejemplo");
    expect(made().rounds).toHaveLength(11);
  });

  it("says it is creating and ignores a second click until it ends", async () => {
    let end = () => {};
    const onCreate = vi.fn(() => new Promise<void>((resolve) => (end = resolve)));
    render(<NewFabric onCreate={onCreate} />);
    const make = screen.getByRole("button", { name: "Crear tejido" });
    fireEvent.click(make);
    fireEvent.click(make);
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(make).toBeDisabled();
    expect(make).toHaveTextContent("Creando…");
    expect(screen.getByRole("button", { name: "Abrir el tapete de ejemplo" })).toBeDisabled();
    await act(async () => end());
    expect(make).toBeEnabled();
    expect(make).toHaveTextContent("Crear tejido");
  });
});
