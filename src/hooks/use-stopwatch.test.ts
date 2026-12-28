import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";
import type { Project } from "@/lib/crochet/types";
import { useProject } from "./use-project";
import { useStopwatch } from "./use-stopwatch";

let visibility: DocumentVisibilityState;
const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const show = (state: DocumentVisibilityState) =>
  act(async () => {
    visibility = state;
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  });

beforeEach(() => {
  vi.useFakeTimers();
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  Reflect.deleteProperty(document, "visibilityState");
});

function start(running = true) {
  const reports: number[] = [];
  const onElapsed = (seconds: number) => void reports.push(seconds);
  const hook = renderHook(({ on }) => useStopwatch(on, onElapsed), { initialProps: { on: running } });
  return { ...hook, reports };
}

describe("useStopwatch", () => {
  it("counts the seconds since the last report only while running", async () => {
    const { result, rerender } = start(false);
    await wait(5000);
    expect(result.current).toBe(0);
    rerender({ on: true });
    await wait(5000);
    expect(result.current).toBe(5);
  });
  it("reports every 30 seconds and starts over", async () => {
    const { result, reports } = start();
    await wait(32_000);
    expect(reports).toEqual([30]);
    expect(result.current).toBe(2);
  });
  it("reports what is left when it is paused, and nothing when there is nothing", async () => {
    const { result, rerender, reports } = start();
    await wait(7000);
    rerender({ on: false });
    expect(reports).toEqual([7]);
    expect(result.current).toBe(0);
    rerender({ on: true });
    rerender({ on: false });
    expect(reports).toEqual([7]);
  });
  it("reports what is left when it is removed", async () => {
    const { unmount, reports } = start();
    await wait(4000);
    unmount();
    expect(reports).toEqual([4]);
  });
  it("does not count while the page is hidden and goes on when it returns", async () => {
    const { result, reports } = start();
    await wait(3000);
    await show("hidden");
    expect(reports).toEqual([3]);
    await wait(60_000);
    await show("visible");
    await wait(2000);
    expect(reports).toEqual([3]);
    expect(result.current).toBe(2);
  });
  it("does not count the hours the computer was asleep", async () => {
    const { result, reports } = start();
    await wait(2000);
    vi.setSystemTime(Date.now() + 8 * 3600_000);
    await wait(1000);
    expect(reports).toEqual([]);
    expect(result.current).toBeLessThanOrEqual(7);
  });
  it.each(["hide", "pagehide"])("the project saved on %s includes the last seconds", async (how) => {
    localStorage.setItem("punto-palette-default-v2", "done");
    const db = installFakeIndexedDB();
    const { result } = renderHook(() => {
      const work = useProject();
      const { update } = work;
      useStopwatch(work.loaded, useAdd(update));
      return work;
    });
    await wait();
    await wait(9000);
    if (how === "hide") await show("hidden");
    else act(() => void window.dispatchEvent(new Event("pagehide")));
    await wait();
    expect((db.read(`project:${result.current.id}`) as Project | undefined)?.workedSeconds).toBe(9);
  });
});

function useAdd(update: ReturnType<typeof useProject>["update"]) {
  return (seconds: number) =>
    update((p) => ({ ...p, workedSeconds: (p.workedSeconds ?? 0) + seconds }));
}
