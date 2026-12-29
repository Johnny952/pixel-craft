import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { NumberField } from "./ui";

afterEach(cleanup);

let current: number;
function Harness() {
  const [value, setValue] = useState(64);
  current = value;
  return <NumberField value={value} max={400} onChange={setValue} />;
}
const open = () => {
  render(<Harness />);
  return screen.getByRole<HTMLInputElement>("spinbutton");
};
const type = (el: HTMLInputElement, value: string) => fireEvent.change(el, { target: { value } });

describe("NumberField", () => {
  it("can be emptied to type another number", () => {
    const el = open();
    type(el, "");
    expect([el.value, current]).toEqual(["", 64]);
    type(el, "80");
    expect(current).toBe(80);
    fireEvent.blur(el);
    expect(el.value).toBe("80");
  });
  it("restores the previous number when left empty", () => {
    const el = open();
    type(el, "");
    fireEvent.blur(el);
    expect([el.value, current]).toEqual(["64", 64]);
  });
  it.each([
    ["500", 400],
    ["0", 1],
    ["12.6", 13],
  ])("adjusts %s to %i on leaving the field", (typed, expected) => {
    const el = open();
    type(el, typed);
    expect(el.value).toBe(typed);
    fireEvent.blur(el);
    expect([current, el.value]).toEqual([expected, String(expected)]);
  });
});
