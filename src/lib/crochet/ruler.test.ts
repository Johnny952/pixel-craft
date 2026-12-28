import { describe, expect, it } from "vitest";
import { rulerLabels } from "./ruler";

const down = (i: number) => i + 1;
const base = { count: 100, numberOf: down, offset: 0, cell: 20, view: 100, needed: 15 };
const numbers = (o: Partial<Parameters<typeof rulerLabels>[0]> = {}) => rulerLabels({ ...base, ...o }).map((l) => l.number);

describe("ruler numbers", () => {
  it("writes each visible line at its middle when there is room", () => {
    expect(rulerLabels(base).slice(0, 2)).toEqual([{ line: 0, number: 1, at: 10 }, { line: 1, number: 2, at: 30 }]);
    expect(numbers()).toEqual([1, 2, 3, 4, 5]);
  });
  it("follows the pattern when it is moved", () => {
    expect(numbers({ offset: -40 })).toEqual([3, 4, 5, 6, 7]);
    expect(numbers({ offset: 60 })).toEqual([1, 2]);
  });
  it("spaces the numbers out when the cells are small", () => {
    expect(numbers({ cell: 4 })).toEqual([1, 5, 10, 15, 20, 25]);
    expect(numbers({ cell: 1 })).toEqual([1, 20, 40, 60, 80, 100]);
  });
  it("counts from the other side when the first line is there", () => {
    expect(numbers({ count: 5, numberOf: (i) => 5 - i })).toEqual([5, 4, 3, 2, 1]);
  });
  it("always writes the current line and removes the numbers it would touch", () => {
    expect(numbers({ cell: 4, current: 10 })).toEqual([1, 5, 11, 15, 20, 25]);
    expect(numbers({ current: 50 })).toEqual([1, 2, 3, 4, 5]);
  });
  it("writes nothing when the pattern is out of view or has no size yet", () => {
    expect(numbers({ offset: 500 })).toEqual([]);
    expect(numbers({ offset: -5000 })).toEqual([]);
    expect(numbers({ cell: 0 })).toEqual([]);
  });
});
