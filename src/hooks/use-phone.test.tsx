import { act, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PHONE_QUERY, usePhone } from "./use-phone";

/** matchMedia that can be flipped, as turning the phone does. */
function fakeMedia(initial: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    matches: initial,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  const matchMedia = vi.fn(() => media);
  vi.stubGlobal("matchMedia", matchMedia);
  return {
    matchMedia,
    listeners,
    change(matches: boolean) {
      media.matches = matches;
      listeners.forEach((listener) => listener());
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("usePhone", () => {
  it("usa el ancho o el alto", () => {
    expect(PHONE_QUERY).toBe("(max-width: 899px), (max-height: 499px)");
    const media = fakeMedia(true);
    const { result } = renderHook(() => usePhone());
    expect(result.current).toBe(true);
    expect(media.matchMedia).toHaveBeenCalledWith(PHONE_QUERY);
  });

  it("cambia al girar", () => {
    const media = fakeMedia(false);
    const { result, unmount } = renderHook(() => usePhone());
    expect(result.current).toBe(false);
    act(() => media.change(true));
    expect(result.current).toBe(true);
    unmount();
    expect(media.listeners.size).toBe(0);
  });

  it("en el servidor es false", () => {
    fakeMedia(true);
    const Probe = () => <>{String(usePhone())}</>;
    expect(renderToString(<Probe />)).toBe("false");
  });
});
