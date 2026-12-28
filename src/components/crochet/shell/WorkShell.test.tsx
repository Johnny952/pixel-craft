import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkShell } from "./WorkShell";

afterEach(cleanup);

const frame = (extra: Partial<Parameters<typeof WorkShell<"a" | "b">>[0]> = {}) => (
  <WorkShell<"a" | "b">
    name="Gorro"
    status="saved"
    onBack={() => {}}
    canvas={<p>Dibujo</p>}
    controls={null}
    {...extra}
  />
);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("WorkShell", () => {
  it("la barra vuelve al menú, nombra el trabajo y solo ofrece lo que le dan", () => {
    const onBack = vi.fn();
    render(frame({ onBack }));
    expect(screen.getByRole("banner")).toHaveTextContent("Gorro");
    click("Volver al menú");
    expect(onBack).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Más" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it("muestra deshacer, porcentaje y el aviso de que no se guardó", () => {
    const run = vi.fn();
    render(frame({ undo: { run, can: true }, progress: 0, status: "blocked" }));
    click("Deshacer");
    expect(run).toHaveBeenCalled();
    expect(screen.getByText("0%")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Sin guardar" })).toBeInTheDocument();
  });

  it("un paso apagado dice por qué", () => {
    const onStep = vi.fn();
    render(
      frame({
        steps: [
          { id: "a", label: "Diseñar" },
          { id: "b", label: "Tejer", disabled: "Primero calcula el patrón." },
        ],
        step: "a",
        onStep,
        stepsLabel: "Fases",
      }),
    );
    expect(screen.getByRole("navigation", { name: "Fases" })).toBeInTheDocument();
    const off = screen.getByRole("button", { name: /Tejer/ });
    expect(off).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText("Primero calcula el patrón.")).toBeNull();
    fireEvent.click(off);
    expect(screen.getByText("Primero calcula el patrón.")).toBeInTheDocument();
    expect(onStep).not.toHaveBeenCalled();
    click(/Diseñar/);
    expect(screen.queryByText("Primero calcula el patrón.")).toBeNull();
  });

  it("el panel lateral solo existe en escritorio", () => {
    render(frame({ aside: <p>Lateral</p> }));
    expect(screen.getByText("Lateral")).toBeInTheDocument();
    cleanup();
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    render(frame({ aside: <p>Lateral</p> }));
    expect(screen.queryByText("Lateral")).toBeNull();
    vi.unstubAllGlobals();
  });
});
