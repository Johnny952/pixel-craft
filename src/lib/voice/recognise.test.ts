import { describe, expect, it } from "vitest";
import { hush, join, say, type FakeWord } from "@/test/fake-voice";
import { createListener, type Utterance } from "./listener";
import { recognise, train } from "./recognise";

function word(name: FakeWord, options: Parameters<typeof say>[1] = {}): Utterance {
  const heard: Utterance[] = [];
  const listener = createListener(16000, (u) => heard.push(u));
  listener.push(join(hush(700), say(name, options), hush(700)));
  expect(heard).toHaveLength(1);
  return heard[0]!;
}
const takes = (name: FakeWord) =>
  [0.92, 1, 1.08, 0.96, 1.04].map((tempo, i) =>
    word(name, { tempo, pitch: 122 + i * 4, seed: i + 1 }),
  );
const model = () => train({ next: takes("siguiente"), previous: takes("anterior") });

describe("recognise", () => {
  it("tells the two commands apart in a take it has not heard", () => {
    const m = model();
    expect(recognise(m, word("siguiente", { tempo: 1.05, pitch: 128, seed: 20 })).command).toBe("next");
    expect(recognise(m, word("anterior", { tempo: 0.95, pitch: 133, seed: 21 })).command).toBe("previous");
  });

  it("does nothing with another word", () => {
    expect(recognise(model(), word("mundo", { seed: 9 })).command).toBeNull();
  });

  it("does not care how loud the command is", () => {
    expect(recognise(model(), word("siguiente", { gain: 0.05, seed: 22 })).command).toBe("next");
  });

  it("reports how far the sound was from each command, relative to the limit", () => {
    const { scores } = recognise(model(), word("siguiente", { seed: 23 }));
    expect(scores.next).toBeLessThan(1);
    expect(scores.previous).toBeGreaterThan(scores.next);
  });
});

describe("train", () => {
  it("finds nothing wrong with clear samples", () => {
    expect(model().problems).toEqual([]);
  });

  it("warns when both commands sound alike", () => {
    const m = train({ next: takes("siguiente"), previous: takes("siguiente") });
    expect(m.problems).toContainEqual({ kind: "alike" });
  });

  it("points at the command whose samples do not match each other", () => {
    const mixed = [...takes("siguiente").slice(0, 4), word("mundo")];
    const m = train({ next: mixed, previous: takes("anterior") });
    expect(m.problems).toContainEqual({ kind: "uneven", command: "next" });
  });
});
