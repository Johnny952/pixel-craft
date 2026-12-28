import { describe, expect, it } from "vitest";
import { STITCH_IDS, STITCHES } from "./catalogue";
import { LESSONS } from "./lessons";

const ids = (id: (typeof STITCH_IDS)[number]) => LESSONS[id].videos.map((v) => v.id);
const text = (id: (typeof STITCH_IDS)[number]) => LESSONS[id].steps.join(" ");

describe("LESSONS", () => {
  it.each(STITCH_IDS)("teaches %s with a use, 3 to 7 steps and up to two videos", (id) => {
    const { use, steps, videos } = LESSONS[id];
    expect(use.length).toBeGreaterThan(20);
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps.length).toBeLessThanOrEqual(7);
    expect(videos.length).toBeLessThanOrEqual(2);
    for (const video of videos) {
      expect(video.id).toMatch(/^[\w-]{11}$/);
      expect(video.title).not.toBe("");
      expect(video.channel).not.toBe("");
      expect(typeof video.approved).toBe("boolean");
    }
  });

  it("takes the first two videos of each row of the research", () => {
    expect(Object.fromEntries(STITCH_IDS.map((id) => [id, ids(id)]))).toEqual({
      cadena: ["IUHgtRz8gAs", "OS_vGCLp1EY"],
      raso: ["UoO99kHoFKQ", "9I3YvTvdXfo"],
      bajo: ["G5TpOxfi91U", "ahTgXmh0Sp4"],
      medio: ["PXt9obwiBwU", "TwQzSA6xnEM"],
      alto: ["1O_IOGUXv5I", "cf0rHSfDEnU"],
      doble: ["3g2489K5z4E", "IDiPUa5Bc9U"],
      v: ["hBtvRdbHKD8"],
      abanico: ["blFPX9lCFcY", "xCCDBFxnGVY"],
      picot: ["VALowxuHzmE", "QtCf-PaX-3w"],
      puff: ["i4bFOwoBipU", "P5fPYma75xc"],
      pina: ["i4bFOwoBipU", "P5fPYma75xc"],
    });
  });

  it("titles each video with its topic and note", () => {
    expect(LESSONS.cadena.videos[0]!.title).toBe(
      "Cadena (cadeneta) (clase 1, incluye el nudo inicial)",
    );
    expect(LESSONS.alto.videos[1]!.title).toBe("Punto alto");
  });

  it.each(["v", "abanico"] as const)("does not count the climbing chains of %s", (id) => {
    expect(text(id)).toContain("sube antes con 3 cadenas, que no cuentan como punto");
  });

  it.each(STITCH_IDS.filter((id) => STITCHES[id].startChains > 0))(
    "starts a round of %s with the chains of the catalogue",
    (id) => {
      const n = STITCHES[id].startChains;
      expect(text(id)).toContain(`sube antes con ${n} ${n === 1 ? "cadena" : "cadenas"}`);
    },
  );

  it("builds the compound stitches as the app draws them", () => {
    expect(text("v")).toMatch(/1 alto.*1 cadena.*otro alto.*mismo/);
    expect(text("abanico")).toMatch(/5 altos.*mismo/);
    expect(text("picot")).toMatch(/1 bajo.*3 cadenas/);
    expect(text("pina")).toMatch(/5 altos.*mismo/);
  });
});
