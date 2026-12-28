import { useState } from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { MAX_LAYERS } from "@/lib/crochet/project-schema";
import { addImage } from "@/lib/crochet/layers";
import type { Layer, Project } from "@/lib/crochet/types";
import { Composer } from "./Composer";

// jsdom does not decode images: a file whose content is "broken" stands for a damaged one.
vi.mock("@/lib/crochet/render", async (original) => ({
  ...(await original<typeof import("@/lib/crochet/render")>()),
  loadImage: async (src: string) => {
    if (atob(src.split(",")[1] ?? "") === "broken") throw new Error("decode");
    return { naturalWidth: 10, naturalHeight: 10 };
  },
}));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.spyOn(toast, "error").mockReturnValue(1);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

let current: Layer[];
let project: Project;
function Harness({ initial }: { initial: Layer[] | Project }) {
  const [state, setState] = useState<Project>(() => (Array.isArray(initial) ? { ...defaultProject(), palette: [], pattern: null, layers: initial } : initial));
  project = state;
  current = state.layers;
  return <Composer settings={state.settings} layers={state.layers} background="#ffffff"
    onLayers={(fn) => setState((p) => ({ ...p, layers: fn(p.layers) }))} onAddImage={(layer) => setState((p) => addImage(p, layer))} />;
}
const file = (name: string, type: string, content = "ok") => new File([content], name, { type });
const upload = (container: HTMLElement, files: File[]) => {
  const input = container.querySelector('input[type="file"]');
  if (!input) throw new Error("no file input");
  fireEvent.change(input, { target: { files } });
};
const existing = (n: number): Layer[] => Array.from({ length: n }, (_, i) => ({
  id: `l${i}`, name: "x", src: "data:image/png;base64,AA==", naturalW: 1, naturalH: 1, x: 0, y: 0, scale: 1, rotation: 0,
  flipX: false, flipY: false, opacity: 1, crop: { x: 0, y: 0, w: 1, h: 1 }, visible: true,
}));

describe("Composer image upload", () => {
  it("skips a format that could not be saved and says which file it was", async () => {
    const { container } = render(<Harness initial={[]} />);
    upload(container, [file("foto.gif", "image/gif"), file("buena.png", "image/png")]);
    await waitFor(() => expect(current.map((l) => l.name)).toEqual(["buena.png"]));
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("foto.gif"));
  });
  it("continues with the other images when one is damaged", async () => {
    const { container } = render(<Harness initial={[]} />);
    upload(container, [file("rota.png", "image/png", "broken"), file("buena.png", "image/png")]);
    await waitFor(() => expect(current.map((l) => l.name)).toEqual(["buena.png"]));
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("rota.png"));
  });
  it("stops at the layer limit even within one selection of files", async () => {
    const { container } = render(<Harness initial={existing(MAX_LAYERS - 1)} />);
    upload(container, [file("a.png", "image/png"), file("b.png", "image/png")]);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("b.png")));
    expect(current).toHaveLength(MAX_LAYERS);
  });
  it("starts from the uploaded photos instead of the demo", async () => {
    const { container } = render(<Harness initial={defaultProject()} />);
    upload(container, [file("a.png", "image/png"), file("b.png", "image/png")]);
    await waitFor(() => expect(current.map((l) => l.name)).toEqual(["a.png", "b.png"]));
    expect(project.palette).toEqual([]);
  });
  it("leaves the demo alone when the photo cannot be read", async () => {
    const { container } = render(<Harness initial={defaultProject()} />);
    upload(container, [file("rota.png", "image/png", "broken")]);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(project).toEqual(defaultProject());
  });
});
