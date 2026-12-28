import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerOffline } from "./register";

let sw: EventTarget & { controller: unknown; register: ReturnType<typeof vi.fn> };
beforeEach(() => {
  sw = Object.assign(new EventTarget(), { controller: null, register: vi.fn(async () => ({})) });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: sw });
});
afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
});
const takeControl = () => sw.dispatchEvent(new Event("controllerchange"));

it("announces once that the app works offline", () => {
  const ready = vi.fn();
  registerOffline(ready, true);
  expect(sw.register).toHaveBeenCalledWith("/sw.js");
  expect(ready).not.toHaveBeenCalled();
  takeControl();
  takeControl();
  expect(ready).toHaveBeenCalledTimes(1);
});

it("stays quiet when a later version takes over", () => {
  sw.controller = {};
  const ready = vi.fn();
  registerOffline(ready, true);
  takeControl();
  expect(ready).not.toHaveBeenCalled();
});

it("does nothing in development or without browser support", () => {
  registerOffline(vi.fn(), false);
  expect(sw.register).not.toHaveBeenCalled();
  Reflect.deleteProperty(navigator, "serviceWorker");
  expect(() => registerOffline(vi.fn(), true)).not.toThrow();
});

it("keeps the app running if the registration is refused", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  sw.register.mockRejectedValue(new Error("no"));
  registerOffline(vi.fn(), true);
  await vi.waitFor(() => expect(warn).toHaveBeenCalled());
  warn.mockRestore();
});
