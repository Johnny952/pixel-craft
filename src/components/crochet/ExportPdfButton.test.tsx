import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { defaultProject } from "@/lib/crochet/defaults";
import type { Project } from "@/lib/crochet/types";
import { ExportPdfButton } from "./ExportPdfButton";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const ready = (): Project => ({
  ...defaultProject(), name: "Flor", palette: [{ id: "a", hex: "#ffffff", name: "Crema" }],
  pattern: { cols: 1, rows: 1, cells: [0] },
});
const button = () => screen.getByRole<HTMLButtonElement>("button", { name: /PDF/ });

describe("ExportPdfButton", () => {
  it("is disabled until there is a pattern", () => {
    render(<ExportPdfButton project={{ ...ready(), pattern: null }} />);
    expect(button().disabled).toBe(true);
  });
  it("downloads a PDF named after the project", async () => {
    let blob: Blob | undefined, name = "";
    URL.createObjectURL = (b) => { blob = b as Blob; return "blob:x"; };
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    render(<ExportPdfButton project={ready()} />);
    fireEvent.click(button());
    await waitFor(() => expect(name).toBe("Flor.pdf"));
    expect(blob?.type).toBe("application/pdf");
    await waitFor(() => expect(button().disabled).toBe(false));
  });
  it("shows that it is working before the slow part starts", async () => {
    let painted = "", atStart: string | undefined;
    const project = ready();
    const cells = project.pattern!.cells;
    Object.defineProperty(project.pattern, "cells", { get: () => { atStart ??= painted; return cells; } });
    URL.createObjectURL = () => "blob:x";
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<ExportPdfButton project={project} />);
    fireEvent.click(button());
    requestAnimationFrame(() => { painted = button().textContent ?? ""; });
    await waitFor(() => expect(atStart).toBeDefined());
    expect(atStart).toBe("Creando PDF…");
    await waitFor(() => expect(button().disabled).toBe(false));
  });
  it("says so when the PDF cannot be created and lets you retry", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    URL.createObjectURL = () => { throw new Error("no"); };
    render(<ExportPdfButton project={ready()} />);
    fireEvent.click(button());
    await waitFor(() => expect(error).toHaveBeenCalledWith("No se pudo crear el PDF. Inténtalo de nuevo."));
    await waitFor(() => expect(button().disabled).toBe(false));
  });
});
