import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STITCH_IDS, STITCHES } from "@/lib/crochet/fabric/catalogue";
import { LESSONS } from "@/lib/crochet/fabric/lessons";
import { stubCanvas } from "./canvas-stubs";
import { LessonCard } from "./LessonCard";
import { StitchPicker } from "./StitchPicker";

// Una copia: aprobar un video en una prueba no toca los datos de la app.
vi.mock("@/lib/crochet/fabric/lessons", async (original) => {
  const real = await original<typeof import("@/lib/crochet/fabric/lessons")>();
  return { LESSONS: structuredClone(real.LESSONS) };
});

const pristine = structuredClone(LESSONS);
let canvases: ReturnType<typeof stubCanvas>;

beforeEach(() => {
  canvases = stubCanvas();
  // Ningún video aprobado, sea cual sea el archivo.
  for (const id of STITCH_IDS) for (const v of LESSONS[id].videos) v.approved = false;
});
afterEach(() => {
  Object.assign(LESSONS, structuredClone(pristine));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const drawn = () => [...canvases.values()].flatMap((c) => c.calls);

describe("LessonCard", () => {
  it("shows the name, the synonyms, what it is for and the steps", () => {
    render(<LessonCard stitch="raso" />);
    expect(screen.getByRole("heading", { name: "raso" })).toBeInTheDocument();
    expect(screen.getByText(/deslizado, enano/)).toBeInTheDocument();
    expect(screen.getByText(LESSONS.raso.use)).toBeInTheDocument();
    const steps = within(screen.getByRole("list", { name: "Pasos" })).getAllByRole("listitem");
    expect(steps.map((s) => s.textContent)).toEqual(LESSONS.raso.steps);
  });

  it.each(STITCH_IDS)("draws %s with the fabric painter", (id) => {
    render(<LessonCard stitch={id} />);
    const canvas = screen.getByRole("img", { name: `Dibujo de ${STITCHES[id].name}` });
    const { calls } = canvases.get(canvas as HTMLCanvasElement)!;
    expect(calls.filter((c) => c.name === "stroke").length).toBeGreaterThan(0);
    const numbers = drawn().flatMap((c) => c.args.filter((a) => typeof a === "number"));
    expect(numbers.filter((n) => !Number.isFinite(n))).toEqual([]);
    expect((canvas as HTMLCanvasElement).width).toBeGreaterThan(0);
  });

  it.each(STITCH_IDS)("keeps the yarn of %s inside its drawing", (id) => {
    render(<LessonCard stitch={id} />);
    // El último número de cada trazo es la altura, en unidades del tejido.
    const heights = drawn()
      .filter((c) => ["moveTo", "lineTo", "bezierCurveTo", "quadraticCurveTo"].includes(c.name))
      .map((c) => c.args.at(-1) as number);
    // Menos que medio grosor de hilo y el borde de arriba se corta.
    expect(Math.min(...heights)).toBeGreaterThan(0.25);
  });

  it("says nothing about videos that are not approved", () => {
    const { container } = render(<LessonCard stitch="alto" />);
    expect(screen.queryByText(/video|youtube/i)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    for (const video of LESSONS.alto.videos) expect(container.innerHTML).not.toContain(video.id);
  });

  it("loads the player only when asked, and always links to YouTube", () => {
    const [first, second] = LESSONS.alto.videos as [
      (typeof LESSONS.alto.videos)[number],
      (typeof LESSONS.alto.videos)[number],
    ];
    first.approved = true;
    const { container } = render(<LessonCard stitch="alto" />);
    expect(screen.getByRole("heading", { name: "Videos" })).toBeInTheDocument();
    expect(container.querySelector("iframe")).toBeNull();
    const link = () => screen.getByRole("link", { name: `Ver en YouTube: ${first.channel}` });
    expect(link()).toHaveAttribute("href", `https://www.youtube.com/watch?v=${first.id}`);
    expect(link()).toHaveAttribute("rel", "noreferrer");
    expect(container.innerHTML).not.toContain(second.id);

    fireEvent.click(screen.getByRole("button", { name: `Ver video de ${first.channel}` }));
    const player = container.querySelector("iframe")!;
    expect(player).toHaveAttribute("src", `https://www.youtube-nocookie.com/embed/${first.id}`);
    expect(player).toHaveAttribute("title", `${first.title}, ${first.channel}`);
    expect(link()).toBeInTheDocument();
  });
});

describe("the card from the stitch picker", () => {
  it("opens each stitch's card without choosing it", () => {
    const onPick = vi.fn();
    render(<StitchPicker value="bajo" onPick={onPick} />);
    const group = within(screen.getByRole("group", { name: "Puntos" }));
    for (const id of STITCH_IDS) {
      const { name } = STITCHES[id];
      const open = group.getByRole("button", { name: `Ficha de ${name}` });
      expect(open.parentElement!.closest("button")).toBeNull();
      expect(open).not.toHaveAttribute("aria-pressed");
      open.focus();
      fireEvent.click(open);
      const dialog = screen.getByRole("dialog", { name: `Cómo se teje: ${name}` });
      expect(within(dialog).getByRole("heading", { name })).toBeInTheDocument();
      fireEvent.keyDown(dialog, { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
    }
    expect(onPick).not.toHaveBeenCalled();
    expect(group.getByRole("button", { name: "bajo" })).toHaveAttribute("aria-pressed", "true");
    expect(group.getByRole("button", { name: "alto" })).toHaveAttribute("aria-pressed", "false");
  });

  it("gives the focus back to the button that opened it", async () => {
    render(<StitchPicker onPick={() => {}} />);
    const open = screen.getByRole("button", { name: "Ficha de alto" });
    open.focus();
    fireEvent.click(open);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    await vi.waitFor(() => expect(open).toHaveFocus());
  });

  it("offers only the cards of the stitches it shows", () => {
    render(<StitchPicker onPick={() => {}} anchoredOnly />);
    expect(screen.queryByRole("button", { name: "Ficha de cadena" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ficha de alto" })).toBeInTheDocument();
  });
});
