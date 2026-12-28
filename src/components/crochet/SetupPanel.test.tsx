import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import type { Settings } from "@/lib/crochet/types";
import { SetupPanel } from "./SetupPanel";

afterEach(cleanup);

let current: Settings;
function Harness({ initial }: { initial: Settings }) {
  const [settings, setSettings] = useState(initial);
  current = settings;
  return <SetupPanel settings={settings} onChange={setSettings} />;
}

const setup = (extra: Partial<Settings> = {}) =>
  render(<Harness initial={{ ...defaultProject().settings, cols: 64, rows: 64, ...extra }} />);
const input = (label: RegExp) => screen.getByLabelText<HTMLInputElement>(label);
const type = (el: HTMLInputElement, value: string) => fireEvent.change(el, { target: { value } });

describe("SetupPanel number fields", () => {
  it.each([
    [/^Columnas/, "cols"],
    [/^Filas/, "rows"],
  ] as const)("%s can be emptied to type another number", (label, key) => {
    setup();
    const el = input(label);
    type(el, "");
    expect(el.value).toBe("");
    expect(current[key]).toBe(64);
    type(el, "80");
    expect(current[key]).toBe(80);
    fireEvent.blur(el);
    expect(el.value).toBe("80");
  });
  it("restores the previous number when left empty", () => {
    setup();
    const el = input(/^Columnas/);
    type(el, "");
    fireEvent.blur(el);
    expect(el.value).toBe("64");
    expect(current.cols).toBe(64);
  });
  it.each([
    ["500", 400],
    ["0", 1],
    ["12.6", 13],
  ])("adjusts %s to %i on leaving the field", (typed, expected) => {
    setup();
    const el = input(/^Columnas/);
    type(el, typed);
    expect(el.value).toBe(typed);
    fireEvent.blur(el);
    expect(current.cols).toBe(expected);
    expect(el.value).toBe(String(expected));
  });
  it("lets the custom gauge be emptied too", () => {
    setup({ stitch: "custom", gaugeStitches: 18, gaugeRows: 20 });
    const fields = screen.getAllByRole<HTMLInputElement>("spinbutton").slice(-2);
    for (const el of fields) type(el, "");
    expect([current.gaugeStitches, current.gaugeRows]).toEqual([18, 20]);
    for (const el of fields) { type(el, "300"); fireEvent.blur(el); }
    expect([current.gaugeStitches, current.gaugeRows]).toEqual([100, 100]);
  });
});
