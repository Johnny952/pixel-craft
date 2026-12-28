import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import type { Project } from "@/lib/crochet/types";
import { Tracker } from "./Tracker";

vi.mock("./PatternCanvas", () => ({ PatternCanvas: () => null }));
afterEach(cleanup);

let current: Project;
function Harness({ initial }: { initial: Project }) {
  const [project, setProject] = useState(initial);
  current = project;
  return <Tracker project={project} update={(fn) => setProject((p) => fn(p))} />;
}

function project(position: number): Project {
  const p = defaultProject();
  return {
    ...p,
    settings: { ...p.settings, cols: 3, rows: 2, start: "br" },
    pattern: { cols: 3, rows: 2, cells: [0, 0, 0, 0, 0, 0] },
    palette: [{ id: "a", hex: "#ffffff", name: "Blanco" }],
    progress: { mode: "row", step: 1, position },
  } as Project;
}

describe("Tracker working order", () => {
  it("changes the row and column origins independently and keeps the progress count", () => {
    render(<Harness initial={project(3)} />);
    fireEvent.change(screen.getByLabelText(/Orden de las filas/), { target: { value: "t" } });
    expect(current.settings.start).toBe("tr");
    fireEvent.change(screen.getByLabelText(/Orden de las columnas/), { target: { value: "l" } });
    expect(current.settings.start).toBe("tl");
    expect(current.progress.position).toBe(3);
  });
  it("explains the effect on progress only once work has started", () => {
    render(<Harness initial={project(0)} />);
    expect(screen.queryByText(/Al cambiar el orden/)).toBeNull();
    cleanup();
    render(<Harness initial={project(3)} />);
    expect(screen.getByText(/Al cambiar el orden/)).toBeTruthy();
  });
});

describe("Tracker jump to line", () => {
  const field = () => screen.getByLabelText<HTMLInputElement>("Ir a fila");
  it("does not move the progress while the number is being typed", () => {
    render(<Harness initial={project(4)} />);
    fireEvent.change(field(), { target: { value: "" } });
    expect(current.progress.position).toBe(4);
    fireEvent.blur(field());
    expect(current.progress.position).toBe(4);
    expect(field().value).toBe("2");
  });
  it("keeps the exact position when the line does not change", () => {
    render(<Harness initial={project(4)} />);
    fireEvent.focus(field());
    fireEvent.blur(field());
    expect(current.progress.position).toBe(4);
  });
  it("jumps when the number is confirmed", () => {
    render(<Harness initial={project(4)} />);
    fireEvent.change(field(), { target: { value: "1" } });
    expect(current.progress.position).toBe(4);
    fireEvent.blur(field());
    expect(current.progress.position).toBe(0);
  });
});

describe("Tracker keyboard", () => {
  // fireEvent returns false when the default action (activating the button) was prevented.
  it("leaves Space to the focused button", () => {
    render(<Harness initial={project(3)} />);
    const button = screen.getByText("Reiniciar progreso");
    expect(fireEvent.keyDown(button, { key: " " })).toBe(true);
    expect(current.progress.position).toBe(3);
  });
  it("advances with Space when no control is focused", () => {
    render(<Harness initial={project(0)} />);
    expect(fireEvent.keyDown(document.body, { key: " " })).toBe(false);
    expect(current.progress.position).toBe(3);
  });
  it("still moves with the arrows while a button is focused", () => {
    render(<Harness initial={project(0)} />);
    fireEvent.keyDown(screen.getByText("Reiniciar progreso"), { key: "ArrowRight" });
    expect(current.progress.position).toBe(3);
  });
});
