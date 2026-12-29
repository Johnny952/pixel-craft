import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import * as storage from "@/lib/crochet/storage";
import type { Project } from "@/lib/crochet/types";
import { ExportButton } from "./ExportButton";

beforeEach(() => vi.spyOn(storage, "downloadBlob").mockImplementation(() => {}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const project: Project = { ...defaultProject(), pattern: { cols: 1, rows: 1, cells: [0] } };
const button = () => screen.getByRole<HTMLButtonElement>("button");
/** Two taps before React paints the button disabled. */
const tapTwice = () =>
  act(() => {
    fireEvent.click(button());
    fireEvent.click(button());
  });

describe("ExportButton", () => {
  it("dos toques seguidos crean y descargan una sola vez, y luego vuelve a servir", async () => {
    let finish = (_: Blob) => {};
    const create = vi.fn(() => new Promise<Blob>((done) => (finish = done)));
    render(<ExportButton project={project} kind="PDF" icon={FileText} create={create} />);
    tapTwice();
    expect(button().disabled).toBe(true);
    await waitFor(() => expect(create).toHaveBeenCalled());
    await act(async () => finish(new Blob(["x"])));
    expect(create).toHaveBeenCalledTimes(1);
    expect(storage.downloadBlob).toHaveBeenCalledTimes(1);
    expect(button().disabled).toBe(false);
    fireEvent.click(button());
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  });

  it("si falla, avisa una vez y vuelve a servir", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = vi.spyOn(toast, "error").mockReturnValue(1);
    const create = vi.fn(() => Promise.reject(new Error("no")));
    render(<ExportButton project={project} kind="PDF" icon={FileText} create={create} />);
    tapTwice();
    await waitFor(() => expect(button().disabled).toBe(false));
    expect(create).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    fireEvent.click(button());
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  });
});
