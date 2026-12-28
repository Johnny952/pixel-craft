import { describe, expect, it } from "vitest";
import { shuffledPrompts, summarise, type Trial } from "./trial";

const scores = { next: 0.5, previous: 2 };
const hit = (command: "next" | "previous" | null) => ({ command, scores });

describe("summarise", () => {
  it("counts the first recognised command of each prompt", () => {
    const trial: Trial = {
      kind: "commands",
      noise: "quiet",
      prompts: [
        { asked: "next", heard: [hit("next")] },
        { asked: "next", heard: [hit(null), hit("next")] },
        { asked: "previous", heard: [hit("next")] },
        { asked: "previous", heard: [hit(null)] },
        { asked: "previous", heard: [] },
      ],
    };
    expect(summarise(trial)).toEqual({ asked: 5, right: 2, wrong: 1, missed: 2, repeated: 0 });
  });

  it("counts commands beyond the first as repeated steps", () => {
    const trial: Trial = {
      kind: "commands",
      noise: "tv",
      prompts: [{ asked: "next", heard: [hit("next"), hit("next")] }],
    };
    expect(summarise(trial)).toMatchObject({ right: 1, repeated: 1 });
  });

  it("turns false steps into a rate per hour", () => {
    const trial: Trial = {
      kind: "idle",
      noise: "tv",
      seconds: 300,
      heard: [hit("next"), hit(null), hit("previous")],
    };
    expect(summarise(trial)).toEqual({ false: 2, sounds: 3, perHour: 24 });
  });

  it("has no rate before any time has passed", () => {
    expect(summarise({ kind: "idle", noise: "quiet", seconds: 0, heard: [] })).toMatchObject({
      perHour: null,
    });
  });
});

describe("shuffledPrompts", () => {
  it("asks for each command the same number of times", () => {
    const prompts = shuffledPrompts(5);
    expect(prompts.filter((p) => p === "next")).toHaveLength(5);
    expect(prompts.filter((p) => p === "previous")).toHaveLength(5);
  });

  it("follows the given randomness", () => {
    expect(shuffledPrompts(3, () => 0)).not.toEqual(shuffledPrompts(3, () => 0.99));
  });
});
