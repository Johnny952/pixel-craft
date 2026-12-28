import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useWakeLock } from "./use-wake-lock";

/** Behaves like the browser's lock: the page can drop it, and so can the system. */
class FakeLock extends EventTarget {
  released = false;
  async release() {
    if (this.released) return;
    this.released = true;
    this.dispatchEvent(new Event("release"));
  }
}

let locks: FakeLock[];
let request: () => Promise<FakeLock>;
let visibility: DocumentVisibilityState;
const held = () => locks.filter((l) => !l.released).length;
const flush = () => act(async () => {});
const show = (state: DocumentVisibilityState) =>
  act(async () => {
    visibility = state;
    if (state === "hidden") await Promise.all(locks.map((l) => l.release()));
    document.dispatchEvent(new Event("visibilitychange"));
  });

beforeEach(() => {
  locks = [];
  visibility = "visible";
  request = async () => {
    const lock = new FakeLock();
    locks.push(lock);
    return lock;
  };
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: { request: () => request() },
  });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, "visibilityState");
  Reflect.deleteProperty(navigator, "wakeLock");
});

describe("useWakeLock", () => {
  it("holds one lock while active and drops it when it stops", async () => {
    const { result, rerender } = renderHook(({ on }) => useWakeLock(on), {
      initialProps: { on: true },
    });
    await flush();
    expect([held(), result.current]).toEqual([1, true]);
    rerender({ on: false });
    await flush();
    expect([held(), result.current]).toEqual([0, false]);
  });
  it("does not ask for a lock while inactive", async () => {
    renderHook(() => useWakeLock(false));
    await flush();
    await show("visible");
    expect(locks).toHaveLength(0);
  });
  it("drops the lock on unmount", async () => {
    const { unmount } = renderHook(() => useWakeLock(true));
    await flush();
    unmount();
    await flush();
    expect(locks).toHaveLength(1);
    expect(held()).toBe(0);
  });
  it("drops a lock that is granted after unmounting", async () => {
    let grant = () => {};
    const lock = new FakeLock();
    request = () =>
      new Promise((resolve) => {
        grant = () => {
          locks.push(lock);
          resolve(lock);
        };
      });
    const { unmount } = renderHook(() => useWakeLock(true));
    unmount();
    grant();
    await flush();
    expect(lock.released).toBe(true);
  });
  it("takes the lock again when the page comes back to the front", async () => {
    const { result } = renderHook(() => useWakeLock(true));
    await flush();
    await show("hidden");
    expect([held(), result.current]).toEqual([0, false]);
    await show("visible");
    expect([held(), result.current]).toEqual([1, true]);
  });
  it("never keeps two locks", async () => {
    renderHook(() => useWakeLock(true));
    await show("visible");
    await show("visible");
    expect(locks).toHaveLength(1);
  });
  it("reports false when the system refuses, and tries again on return", async () => {
    const grant = request;
    request = () => Promise.reject(new DOMException("Low battery", "NotAllowedError"));
    const { result } = renderHook(() => useWakeLock(true));
    await flush();
    expect(result.current).toBe(false);
    request = grant;
    await show("visible");
    expect(result.current).toBe(true);
  });
  it("asks again if the page returns before an earlier refusal arrives", async () => {
    const grant = request;
    let refuse = () => {};
    request = () =>
      new Promise((_, reject) => {
        refuse = () => reject(new DOMException("Hidden", "NotAllowedError"));
      });
    const { result } = renderHook(() => useWakeLock(true));
    await show("hidden");
    await show("visible");
    request = grant;
    refuse();
    await flush();
    expect([held(), result.current]).toEqual([1, true]);
  });
  it("reports false in a browser without the feature", async () => {
    Reflect.deleteProperty(navigator, "wakeLock");
    const { result } = renderHook(() => useWakeLock(true));
    await flush();
    expect(result.current).toBe(false);
  });
});
