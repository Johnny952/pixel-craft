import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { defaultProject } from "@/lib/crochet/defaults";
import type { Project } from "@/lib/crochet/types";
import { ExportPngButton } from "./ExportPngButton";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const ready = (): Project => ({
  ...defaultProject(), name: "Año 1", palette: [{ id: "a", hex: "#ffffff", name: "Crema" }],
  pattern: { cols: 1, rows: 1, cells: [0] },
});
const button = () => screen.getByRole<HTMLButtonElement>("button", { name: /PNG/ });
const context = () => new Proxy({ measureText: () => ({ width: 1 }) } as Record<string, unknown>, { get: (t, k) => t[k as string] ?? (() => {}) });

describe("ExportPngButton", () => {
  it("is disabled until there is a pattern", () => {
    render(<ExportPngButton project={{ ...ready(), pattern: null }} />);
    expect(button().disabled).toBe(true);
  });
  it("downloads a PNG named after the project", async () => {
    let blob: Blob | undefined, name = "";
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context() as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done, type) => done(new Blob(["x"], { type: type ?? "" })));
    URL.createObjectURL = (b) => { blob = b as Blob; return "blob:x"; };
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    render(<ExportPngButton project={ready()} />);
    fireEvent.click(button());
    expect(button().textContent).toBe("Creando PNG…");
    await waitFor(() => expect(name).toBe("Año_1.png"));
    expect(blob?.type).toBe("image/png");
    await waitFor(() => expect(button().disabled).toBe(false));
  });
  it("says so when the image cannot be created and lets you retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    render(<ExportPngButton project={ready()} />);
    fireEvent.click(button());
    await waitFor(() => expect(error).toHaveBeenCalledWith("No se pudo crear el PNG. Inténtalo de nuevo."));
    await waitFor(() => expect(button().disabled).toBe(false));
  });
});
