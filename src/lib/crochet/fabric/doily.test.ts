import { describe, expect, it } from "vitest";
import { addRound, newFabric, sampleDoily, setMotif, setRepeats, type Edit } from "./edit";
import type { Fabric } from "./types";

function done(r: Edit): Fabric {
  if (!r.ok) throw new Error(r.reason);
  return r.fabric;
}

const recipe = (f: Fabric) => f.rounds.map(({ motif, repeats }) => ({ motif, repeats }));

describe("the 11-round doily", () => {
  it("can be built from a one-round circle with the designer's operations", () => {
    const target = recipe(sampleDoily());
    let f = newFabric({ shape: "circle", stitch: "alto", rounds: 1, foundation: 0 });

    target.forEach(({ motif, repeats }, round) => {
      if (round > 0) f = done(addRound(f));
      f = done(setMotif(f, round, motif));
      f = done(setRepeats(f, round, repeats));
    });

    expect(recipe(f)).toEqual(target);
    expect(target).toHaveLength(11);
  });
});
