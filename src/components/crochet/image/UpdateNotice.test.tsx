import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UpdateNotice } from "./UpdateNotice";
import type { AutoCompile } from "./useAutoCompile";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const compile = (patch: Partial<AutoCompile>): AutoCompile => ({
  state: "idle",
  changed: [],
  loss: null,
  hasPattern: true,
  run: vi.fn(),
  ...patch,
});

describe("UpdateNotice", () => {
  it("sin nada que decir no muestra nada", () => {
    const { container } = render(<UpdateNotice compile={compile({})} />);
    expect(container).toBeEmptyDOMElement();
  });
  it("mientras calcula dice Calculando… sin ofrecer botones", () => {
    render(<UpdateNotice compile={compile({ state: "working" })} />);
    expect(screen.getByRole("status")).toHaveTextContent("Calculando…");
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("el aviso dice qué se pierde y pide confirmar", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const value = compile({
      state: "ask",
      changed: ["colors"],
      loss: "Se perderán los puntos que cambiaste a mano.",
    });
    render(<UpdateNotice compile={value} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status")).not.toHaveClass("border-destructive");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Cambiaste el número de colores. El patrón sigue como estaba",
    );
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining("Se perderán los puntos que cambiaste a mano."),
    );
    expect(value.run).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(value.run).toHaveBeenCalledTimes(1);
  });
  it("si no se pierde nada, actualiza sin preguntar", () => {
    const confirm = vi.spyOn(window, "confirm");
    const value = compile({ state: "ask", changed: ["size"] });
    render(<UpdateNotice compile={value} />);
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(confirm).not.toHaveBeenCalled();
    expect(value.run).toHaveBeenCalledTimes(1);
  });
  it("la hoja de estilos lo reconoce al preguntar y al fallar, no al calcular", () => {
    const { container, rerender } = render(<UpdateNotice compile={compile({ state: "ask", changed: ["size"] })} />);
    expect(container.firstElementChild).toHaveClass("update-notice");
    rerender(<UpdateNotice compile={compile({ state: "error" })} />);
    expect(container.firstElementChild).toHaveClass("update-notice");
    rerender(<UpdateNotice compile={compile({ state: "working" })} />);
    expect(container.firstElementChild).not.toHaveClass("update-notice");
  });
  it("tras un fallo ofrece Reintentar", () => {
    const value = compile({ state: "error" });
    render(<UpdateNotice compile={value} />);
    expect(screen.getByRole("alert")).toHaveClass("border-destructive");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No se pudo calcular el patrón. Se conservó lo que tenías.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(value.run).toHaveBeenCalledTimes(1);
  });
  it("si falla sin patrón previo, no dice que conservó nada", () => {
    render(<UpdateNotice compile={compile({ state: "error", hasPattern: false })} />);
    expect(screen.getByRole("alert").querySelector("p")?.textContent).toBe(
      "No se pudo calcular el patrón.",
    );
  });
});
