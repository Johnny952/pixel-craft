import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeIndexedDB } from "./fake-indexeddb";
import { renderApp } from "./app";

vi.mock("@/components/crochet/Composer", () => ({ Composer: () => <p>Lienzo</p> }));

beforeEach(() => {
  installFakeIndexedDB();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("addresses", () => {
  it.each([
    ["/?phase=2", "/imagen", "tejer"],
    ["/?phase=9", "/", undefined],
    ["/tejidos?etapa=1", "/tejidos", "tejer"],
    ["/imagen?paso=nada", "/imagen", "foto"],
  ])("%s lleva a una pantalla válida", async (url, pathname, paso) => {
    const { router } = renderApp(url);
    await waitFor(() => expect(router.state.status).toBe("idle"));
    await waitFor(() => expect(router.state.location.pathname).toBe(pathname));
    expect(router.state.location.search).toEqual(paso === undefined ? {} : { paso });
    expect(router.history.location.href).toBe(paso ? `${pathname}?paso=${paso}` : pathname);
    await waitFor(() => expect(screen.queryByText("Abriendo tu taller…")).toBeNull());
    expect(router.history.length).toBe(1);
  });
});
