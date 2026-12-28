import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import type { Corner, Project } from "@/lib/crochet/types";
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

describe("Tracker undo of the last advance", () => {
  const press = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  it("goes back to the exact stitch, also with the keyboard", () => {
    render(<Harness initial={project(1)} />);
    press(/Siguiente fila/);
    expect(current.progress.position).toBe(3);
    press(/Anterior/);
    expect(current.progress.position).toBe(1);
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(current.progress.position).toBe(1);
  });
  it("survives leaving Tejer and coming back", () => {
    render(<Harness initial={project(1)} />);
    press(/Siguiente fila/);
    cleanup();
    render(<Harness initial={current} />);
    press(/Anterior/);
    expect(current.progress.position).toBe(1);
  });
  it.each([
    ["the line", "Ir a fila", "1"],
    ["the mode", "Modo de avance", "stitch"],
    ["the row order", "Orden de las filas", "t"],
  ])("starts over after changing %s by hand", (_, label, value) => {
    render(<Harness initial={{ ...project(5), progress: { mode: "row", step: 1, position: 5, trail: [1, 4] } }} />);
    const field = screen.getByLabelText(new RegExp(`^${label}`));
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field);
    expect(current.progress.trail ?? []).toEqual([]);
  });
});

describe("Tracker direction arrow", () => {
  const arrows = (reading: "diagonal" | "zigzag", start: Corner, mode: "row" | "col", positions: number[]) =>
    positions.map((position) => {
      const p = project(position);
      const { container } = render(
        <Harness initial={{ ...p, settings: { ...p.settings, reading, start }, progress: { ...p.progress, mode } }} />,
      );
      const arrow = container.querySelector(".direction-arrow")?.textContent;
      cleanup();
      return arrow;
    });
  // 3x2 diagonals hold 1, 2, 2 and 1 stitches, so they start at positions 0, 1, 3 and 5.
  it.each([
    ["br", "↗", "↙"],
    ["bl", "↖", "↘"],
    ["tr", "↘", "↖"],
    ["tl", "↙", "↗"],
  ] as const)("follows the diagonals from the %s corner", (start, second, third) => {
    expect(arrows("diagonal", start, "row", [1, 3])).toEqual([second, third]);
  });
  it("shows no direction for a line of a single stitch", () => {
    expect(arrows("diagonal", "br", "row", [0, 5])).toEqual(["•", "•"]);
  });
  it("still follows rows and columns", () => {
    expect(arrows("zigzag", "br", "row", [0, 3])).toEqual(["←", "→"]);
    expect(arrows("zigzag", "br", "col", [0, 2])).toEqual(["↑", "↓"]);
  });
});

describe("Tracker screen", () => {
  let held: number;
  beforeEach(() => {
    held = 0;
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          held++;
          const lock = new EventTarget();
          return Object.assign(lock, {
            release: async () => {
              held--;
              lock.dispatchEvent(new Event("release"));
            },
          });
        },
      },
    });
  });
  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(navigator, "wakeLock");
  });
  it("stays on while there are stitches left and says so", async () => {
    render(<Harness initial={project(3)} />);
    expect(await screen.findByText(/La pantalla seguirá encendida/)).toBeTruthy();
    expect(held).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: /Siguiente fila/ }));
    await waitFor(() => expect(held).toBe(0));
    expect(screen.queryByText(/La pantalla seguirá encendida/)).toBeNull();
  });
  it("is left alone when there is no pattern to work", async () => {
    render(<Harness initial={{ ...project(0), pattern: null }} />);
    await act(async () => {});
    expect(held).toBe(0);
  });
});

describe("Tracker notes and marks", () => {
  const note = (n: number, kind = "fila") => screen.getByLabelText<HTMLTextAreaElement>(`Nota de la ${kind} ${n}`);
  const next = () => fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));
  it("keeps a note for each row and shows it when that row is reached", () => {
    render(<Harness initial={project(0)} />);
    fireEvent.change(note(1), { target: { value: "Aumento al final" } });
    next();
    expect(note(2).value).toBe("");
    expect(document.querySelector(".reading-strip")?.textContent).not.toContain("Aumento");
    fireEvent.click(screen.getByRole("button", { name: /Anterior/ }));
    expect(note(1).value).toBe("Aumento al final");
    expect(document.querySelector(".reading-strip")?.textContent).toContain("Aumento al final");
  });
  it("marks and unmarks the current row", () => {
    render(<Harness initial={project(0)} />);
    const mark = () => screen.getByRole("button", { name: "Marcar fila 1" });
    expect(mark().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(mark());
    expect(mark().getAttribute("aria-pressed")).toBe("true");
    expect(current.lineNotes).toEqual({ f3: { marked: true } });
    fireEvent.click(mark());
    expect(current.lineNotes).toBeUndefined();
  });
  it("lists the rows with notes and goes to them", () => {
    render(<Harness initial={{ ...project(0), lineNotes: { f0: { text: "Cambiar aguja" }, c1: { text: "Otra lectura" } } }} />);
    expect(screen.queryByText("Otra lectura")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Fila 2.*Cambiar aguja/ }));
    expect(current.progress.position).toBe(3);
    expect(note(2).value).toBe("Cambiar aguja");
  });
  it("typing a space in the note does not advance", () => {
    render(<Harness initial={project(0)} />);
    fireEvent.keyDown(note(1), { key: " " });
    expect(current.progress.position).toBe(0);
  });
  it("rows and columns have separate notes", () => {
    render(<Harness initial={{ ...project(0), lineNotes: { f3: { text: "De fila" } }, progress: { mode: "col", step: 1, position: 0 } }} />);
    expect(note(1, "columna").value).toBe("");
  });
});

describe("Tracker knitting time", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const time = () => screen.getByRole("timer").textContent;
  const button = (name: string) => screen.getByRole("button", { name });

  it("starts paused with the time already spent", async () => {
    render(<Harness initial={{ ...project(0), workedSeconds: 3725 }} />);
    await wait(5000);
    expect(time()).toBe("1:02:05");
  });
  it("counts from Empezar to Pausar and stores the time in the project", async () => {
    render(<Harness initial={{ ...project(0), workedSeconds: 60 }} />);
    fireEvent.click(button("Empezar"));
    await wait(5000);
    expect(time()).toBe("0:01:05");
    fireEvent.click(button("Pausar"));
    await wait(5000);
    expect(time()).toBe("0:01:05");
    expect(current.workedSeconds).toBe(65);
  });
  it("stops when the piece is finished and goes on if that is undone", async () => {
    render(<Harness initial={project(3)} />);
    fireEvent.click(button("Empezar"));
    await wait(2000);
    fireEvent.click(button("Siguiente fila"));
    await wait(5000);
    expect(time()).toBe("0:00:02");
    expect(screen.queryByRole("button", { name: "Pausar" })).toBeNull();
    fireEvent.click(button("Anterior"));
    await wait(3000);
    expect(time()).toBe("0:00:05");
  });
  it("goes back to zero only after confirming", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Harness initial={{ ...project(3), workedSeconds: 60 }} />);
    fireEvent.click(button("Poner a cero"));
    expect(current.workedSeconds).toBe(60);
    confirm.mockReturnValue(true);
    fireEvent.click(button("Poner a cero"));
    expect(current.workedSeconds).toBeUndefined();
    expect(current.progress.position).toBe(3);
    expect(screen.queryByRole("button", { name: "Poner a cero" })).toBeNull();
  });
  it("restarting the progress keeps the time", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<Harness initial={{ ...project(3), workedSeconds: 60 }} />);
    fireEvent.click(button("Reiniciar progreso"));
    expect(current.progress.position).toBe(0);
    expect(current.workedSeconds).toBe(60);
  });
  it("after starting with the pointer, Space advances instead of pausing", () => {
    render(<Harness initial={project(0)} />);
    button("Empezar").focus();
    fireEvent.click(button("Empezar"), { detail: 1 });
    expect(document.activeElement).toBe(document.body);
  });
});
