import { describe, expect, it } from "vitest";
import { hush, join, say } from "@/test/fake-voice";
import { createListener, type Utterance } from "./listener";

function hear(sound: Float32Array, rate = 16000, chunk = 128): Utterance[] {
  const heard: Utterance[] = [];
  const listener = createListener(rate, (u) => heard.push(u));
  for (let i = 0; i < sound.length; i += chunk) listener.push(sound.subarray(i, i + chunk));
  return heard;
}

describe("listener", () => {
  it("hears one utterance per word, pauses inside the word included", () => {
    const heard = hear(join(hush(800), say("siguiente"), hush(900), say("anterior"), hush(800)));
    expect(heard).toHaveLength(2);
    // The words last 560 and 570 ms; a little margin around them is fine.
    for (const u of heard) {
      expect(u.length * 10).toBeGreaterThan(450);
      expect(u.length * 10).toBeLessThan(800);
    }
  });

  it("hears nothing in a quiet room", () => {
    expect(hear(hush(4000))).toEqual([]);
  });

  it("ignores a click", () => {
    const click = hush(20, 16000, 0.5);
    expect(hear(join(hush(800), click, hush(1000)))).toEqual([]);
  });

  it("ignores long stretches of talk, and hears the next word on its own", () => {
    const talk = join(...Array.from({ length: 6 }, (_, i) => say("mundo", { seed: i + 1 })));
    const heard = hear(join(hush(800), talk, hush(1200), say("siguiente"), hush(800)));
    expect(heard).toHaveLength(1);
  });

  it("hears words over steady background noise", () => {
    const heard = hear(
      join(
        hush(1500, 16000, 0.01),
        say("siguiente", { gain: 0.4 }),
        hush(1000, 16000, 0.01),
      ),
    );
    expect(heard).toHaveLength(1);
  });

  it("hears a word over a television talking in the background", () => {
    const gap = hush(250);
    const television = join(
      ...Array.from({ length: 14 }, (_, i) =>
        join(say("mundo", { gain: 0.02, pitch: 105, seed: i + 1 }), gap),
      ),
    );
    const sound = television.slice();
    say("siguiente").forEach((v, i) => (sound[i + 16000 * 6] = sound[i + 16000 * 6]! + v));
    const heard = hear(sound);
    expect(heard).toHaveLength(1);
    expect(heard[0]!.length * 10).toBeLessThan(800);
  });

  it("does not depend on how the microphone slices the sound", () => {
    const sound = join(hush(800), say("anterior"), hush(800));
    expect(hear(sound, 16000, 4096)).toEqual(hear(sound, 16000, 128));
  });

  it("works at the 48 kHz most phones use", () => {
    const heard = hear(join(hush(800, 48000), say("anterior", { rate: 48000 }), hush(800, 48000)), 48000);
    expect(heard).toHaveLength(1);
  });
});
