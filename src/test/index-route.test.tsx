import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { Route } from "@/routes/index";
import { installFakeIndexedDB } from "./fake-indexeddb";

vi.mock("@/components/crochet/Composer", () => ({ Composer: () => null }));

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(() => { db = installFakeIndexedDB(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openApp() {
  const root = createRootRoute();
  const index = Route.update({ id: "/", path: "/", getParentRoute: () => root } as never);
  const router = createRouter({ routeTree: root.addChildren([index as never]), history: createMemoryHistory({ initialEntries: ["/"] }) });
  const view = render(<RouterProvider router={router as never} />);
  await screen.findByLabelText("Nombre del proyecto");
  await waitFor(() => expect(screen.queryByText("Abriendo tu taller…")).toBeNull());
  return view;
}
const name = () => screen.getByLabelText<HTMLInputElement>("Nombre del proyecto");
const stored = () => ({ ...defaultProject(), name: "Mi manta", layers: [] });

describe("project page", () => {
  it("asks before an import replaces the current project", async () => {
    db.seed("current", stored());
    const { container } = await openApp();
    expect(name().value).toBe("Mi manta");
    const file = new File([JSON.stringify({ ...stored(), name: "Otro" })], "otro.json");
    if (!file.text) file.text = async () => JSON.stringify({ ...stored(), name: "Otro" });
    const input = container.querySelector('input[type="file"]')!;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    await act(async () => {});
    expect(name().value).toBe("Mi manta");
    confirm.mockReturnValue(true);
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(name().value).toBe("Otro"));
  });
  it("offers the unreadable project instead of hiding it", async () => {
    db.seed("current", { broken: true });
    await openApp();
    expect(screen.getByRole("alert")).toHaveTextContent("no se pudo leer");
    expect(screen.getByText("Descargar copia")).toBeTruthy();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByText("Descartar"));
    expect(db.read("unreadable")).toEqual([{ broken: true }]);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByText("Descartar"));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(db.read("unreadable")).toBeUndefined();
  });
  it("says so when the browser does not let it save", async () => {
    db.fail.open = true;
    await openApp();
    expect(screen.getByText("Sin guardar")).toBeTruthy();
    expect(screen.getByRole("alert")).toHaveTextContent("Exporta");
  });
  it("says so when a save fails", async () => {
    await openApp();
    db.fail.commit = true;
    fireEvent.change(name(), { target: { value: "Bufanda" } });
    expect(await screen.findByText("No se pudo guardar", {}, { timeout: 2000 })).toBeTruthy();
  });
  it("limits the project name to what can be saved", async () => {
    await openApp();
    expect(name()).toHaveAttribute("maxlength", "200");
  });
});
