import { describe, expect, it } from "vitest";
import {
  addRound,
  adjustFrom,
  changeStitch,
  deleteRound,
  duplicateRound,
  flatten,
  newFabric,
  restoreStitch,
  sampleDoily,
  setMotif,
  setRepeats,
  type Edit,
} from "./edit";
import { circle, DOILY, rect } from "./fixtures";
import { fabricSchema } from "./schema";
import type { Fabric } from "./types";
import { fabricWarnings } from "./warnings";

function done(r: Edit) {
  if (!r.ok) throw new Error(r.reason);
  expect(fabricSchema.parse(r.fabric)).toEqual(r.fabric);
  return r;
}
const refused = (reason: string) => ({ ok: false, reason });
const NO_HOLD = "La vuelta necesita al menos un punto que se teja en la anterior";
const MOTIF = "El motivo puede tener de 1 a 24 puntos";
const ROUNDS = "Un tejido puede tener hasta 60 vueltas";
const STITCH_LIMIT = "Un tejido puede tener hasta 10.000 puntos";
const at = (f: Fabric, round: number, n = 0): Fabric => ({
  ...f,
  progress: { ...f.progress, round, done: n },
});

describe("newFabric", () => {
  it("starts with flat rounds", () => {
    const f = newFabric({ shape: "circle", stitch: "alto", rounds: 6, foundation: 30 });
    expect(f.rounds.map((r) => r.repeats)).toEqual([12, 24, 36, 48, 60, 72]);
    expect(f).toMatchObject({
      gaugeCm: 0.5,
      stitchHeight: 100,
      progress: { mode: "group", round: 0, done: 0 },
    });
    expect(new Set(f.rounds.map((r) => r.id)).size).toBe(6);
    expect(fabricSchema.parse(f)).toEqual(f);
  });

  it("fills every row of a rectangle with its base", () => {
    const f = newFabric({ shape: "rectangle", stitch: "alto", rounds: 4, foundation: 30 });
    expect(f.foundation).toBe(30);
    expect(f.rounds.map((r) => r.repeats)).toEqual([30, 30, 30, 30]);
    expect(fabricSchema.parse(f)).toEqual(f);
  });

  it("stops at the last round that fits the limits", () => {
    const f = newFabric({ shape: "circle", stitch: "alto", rounds: 60, foundation: 0 });
    expect(f.rounds).toHaveLength(40); // 12 × (1 + … + 40) = 9840
    expect(fabricSchema.safeParse(f).success).toBe(true);
    const many = newFabric({ shape: "rectangle", stitch: "alto", rounds: 80, foundation: 10 });
    expect(many.rounds).toHaveLength(60);
  });

  it("refuses a starting stitch that cannot hold a round", () => {
    expect(() =>
      newFabric({ shape: "circle", stitch: "cadena", rounds: 3, foundation: 0 }),
    ).toThrow(NO_HOLD);
  });
});

it("builds the sample doily", () => {
  const f = sampleDoily();
  expect(f.rounds.map((r) => [r.motif, r.repeats])).toEqual(DOILY);
  expect(fabricSchema.parse(f)).toEqual(f);
});

describe("setMotif and setRepeats", () => {
  it("says how many single changes a new count erases", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    f.rounds[1]!.changes = { "3": "abanico", "9": "v" };
    const r = setRepeats(f, 1, 26);
    expect(r).toMatchObject({ ok: true, erased: 2 });
    expect(r.ok && r.fabric.rounds[1]!.changes).toEqual({});
    expect(Object.keys(f.rounds[1]!.changes)).toHaveLength(2);
  });

  it("replaces the motif, keeping the repeats", () => {
    const f = circle([["alto"], 12]);
    f.rounds[0]!.changes = { "1": "v" };
    const r = done(setMotif(f, 0, ["alto", "cadena"]));
    expect(r.fabric.rounds[0]).toMatchObject({ motif: ["alto", "cadena"], repeats: 12 });
    expect(r.erased).toBe(1);
    expect(f.rounds[0]!.motif).toEqual(["alto"]);
  });

  it("returns the same fabric when nothing changes", () => {
    const f = circle([["alto"], 12]);
    f.rounds[0]!.changes = { "1": "v" };
    expect(done(setMotif(f, 0, ["alto"])).fabric).toBe(f);
    expect(done(setRepeats(f, 0, 12)).fabric).toBe(f);
  });

  it("refuses what breaks a limit", () => {
    const f = circle([["alto"], 12]);
    expect(setMotif(f, 0, [])).toEqual(refused(MOTIF));
    expect(setMotif(f, 0, Array(25).fill("alto"))).toEqual(refused(MOTIF));
    expect(setMotif(f, 0, ["cadena"])).toEqual(refused(NO_HOLD));
    expect(setRepeats(f, 0, 0)).toEqual(refused("La vuelta necesita al menos una repetición"));
    expect(setRepeats(f, 0, 2.5)).toEqual(refused("La vuelta necesita al menos una repetición"));
    expect(setRepeats(f, 0, 10_001)).toEqual(refused(STITCH_LIMIT));
    expect(setRepeats(f, 0, 1e12)).toEqual(refused(STITCH_LIMIT));
    done(setRepeats(f, 0, 10_000));
  });
});

describe("changeStitch", () => {
  const base = () => circle([["alto"], 12], [["alto", "alto"], 12]);

  it("changes the whole round, keeping its stitch count", () => {
    const f = base();
    f.rounds[1]!.changes = { "3": "v" };
    const r = done(changeStitch(f, 1, 0, "bajo", "round"));
    expect(r.fabric.rounds[1]).toMatchObject({ motif: ["bajo"], repeats: 24, changes: {} });
    expect(r.erased).toBe(1);
    expect(r.fabric.rounds[0]).toBe(f.rounds[0]);
  });

  it("changes one position of every repeat", () => {
    const r = done(changeStitch(base(), 1, 5, "v", "repeat"));
    expect(r.fabric.rounds[1]).toMatchObject({ motif: ["alto", "v"], repeats: 12 });
  });

  it("clears the single changes at a position that every repeat already has", () => {
    const f = at(base(), 1, 5);
    // Posiciones 3 y 7 son el segundo punto del motivo; la 4 es el primero.
    f.rounds[1]!.changes = { "3": "v", "4": "bajo", "7": "abanico" };
    const r = done(changeStitch(f, 1, 3, "alto", "repeat"));
    expect(r.erased).toBe(2);
    expect(r.fabric.rounds[1]).toEqual({ ...f.rounds[1], changes: { "4": "bajo" } });
    expect(r.fabric.progress).toMatchObject({ round: 1, done: 0 });
    expect(Object.keys(f.rounds[1]!.changes)).toHaveLength(3);
    expect(done(changeStitch(r.fabric, 1, 3, "alto", "repeat")).fabric).toBe(r.fabric);
  });

  it("changes a single stitch, and drops the change that matches the motif", () => {
    const f = base();
    const r = done(changeStitch(f, 1, 5, "v", "one"));
    expect(r.fabric.rounds[1]!.changes).toEqual({ "5": "v" });
    expect(f.rounds[1]!.changes).toEqual({});
    const back = done(changeStitch(r.fabric, 1, 5, "alto", "one"));
    expect(back.fabric.rounds[1]!.changes).toEqual({});
    expect(back.erased).toBe(0);
  });

  it("returns the same fabric when nothing changes", () => {
    const f = base();
    for (const scope of ["round", "repeat", "one"] as const) {
      expect(done(changeStitch(f, 1, 0, "alto", scope)).fabric).toBe(f);
    }
  });

  it("refuses to leave a round with nothing to hold it", () => {
    const f = circle([["alto"], 1]);
    expect(changeStitch(f, 0, 0, "cadena", "one")).toEqual(refused(NO_HOLD));
    expect(changeStitch(f, 0, 0, "cadena", "repeat")).toEqual(refused(NO_HOLD));
    expect(changeStitch(f, 0, 0, "cadena", "round")).toEqual(refused(NO_HOLD));
    const two = done(changeStitch(circle([["alto"], 2]), 0, 0, "cadena", "one")).fabric;
    expect(changeStitch(two, 0, 1, "cadena", "one")).toEqual(refused(NO_HOLD));
  });

  it("refuses a position outside the round", () => {
    expect(changeStitch(circle([["alto"], 12]), 0, 12, "v", "one")).toEqual(
      refused("Ese punto no está en la vuelta"),
    );
  });
});

it("restores a single stitch and clears its warning", () => {
  const f = newFabric({ shape: "circle", stitch: "alto", rounds: 3, foundation: 0 });
  const changed = done(changeStitch(f, 2, 4, "abanico", "one")).fabric;
  expect(fabricWarnings(changed)[2]).not.toEqual([]);
  const r = done(restoreStitch(changed, 2, 4));
  expect(r.fabric).toEqual(f);
  expect(r.erased).toBe(0);
  expect(fabricWarnings(r.fabric)[2]).toEqual([]);
});

describe("rounds", () => {
  it("adds a flat round that repeats the last motif", () => {
    const f = newFabric({ shape: "circle", stitch: "alto", rounds: 6, foundation: 0 });
    const r = done(addRound(f));
    expect(r.fabric.rounds).toHaveLength(7);
    expect(r.fabric.rounds[6]).toMatchObject({ motif: ["alto"], repeats: 84, changes: {} });
    expect(f.rounds).toHaveLength(6);
  });

  it("duplicates a round after itself with a new id", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    f.rounds[0]!.changes = { "0": "v" };
    const r = done(duplicateRound(f, 0));
    const [original, copy] = r.fabric.rounds;
    expect(r.fabric.rounds).toHaveLength(3);
    expect(copy).toEqual({ ...original, id: copy!.id });
    expect(copy!.id).not.toBe(original!.id);
    expect(copy!.changes).not.toBe(original!.changes);
    expect(r.erased).toBe(0);
  });

  it("deletes a round with its note, counting its changes", () => {
    const f = circle([["alto"], 12], [["alto"], 24]);
    f.rounds[1]!.changes = { "0": "v" };
    f.lineNotes = { v1: { text: "uno" }, v2: { text: "dos" } };
    const r = done(deleteRound(f, 1));
    expect(r.fabric.rounds).toEqual([f.rounds[0]]);
    expect(r.fabric.lineNotes).toEqual({ v1: { text: "uno" } });
    expect(r.erased).toBe(1);
  });

  it("refuses what breaks a limit", () => {
    expect(deleteRound(circle([["alto"], 12]), 0)).toEqual(
      refused("El tejido necesita al menos una vuelta"),
    );
    const tall = rect(2, ...Array.from({ length: 60 }, () => [["alto"], 2] as [["alto"], number]));
    expect(addRound(tall)).toEqual(refused(ROUNDS));
    expect(duplicateRound(tall, 0)).toEqual(refused(ROUNDS));
    const full = rect(5000, [["alto"], 5000], [["alto"], 5000]);
    expect(addRound(full)).toEqual(refused(STITCH_LIMIT));
    expect(duplicateRound(full, 0)).toEqual(refused(STITCH_LIMIT));
  });
});

describe("flatten and adjustFrom", () => {
  it("flattens only the chosen round", () => {
    const f = circle([["alto"], 12], [["alto"], 30], [["alto"], 60]);
    const r = done(flatten(f, 1));
    expect(r.fabric.rounds.map((x) => x.repeats)).toEqual([12, 24, 60]);
    expect(r.fabric.rounds[2]).toBe(f.rounds[2]);
  });

  it("leaves a round with only a zone warning as it is", () => {
    const f = circle(...[12, 24, 36, 48, 60, 68].map((n) => [["alto"], n] as [["alto"], number]));
    f.rounds[5]!.changes = { "4": "v" };
    expect(fabricWarnings(f)[5]!.map((w) => w.kind)).toEqual(["zone"]);
    expect(done(flatten(f, 5)).fabric).toBe(f);
    expect(done(adjustFrom(f, 5)).fabric).toBe(f);
  });

  it("adjusts outward without touching rounds that are fine", () => {
    const f = circle([["alto"], 12], [["alto"], 30], [["alto"], 36], [["alto"], 60]);
    const r = done(adjustFrom(f, 1));
    expect(r.fabric.rounds.map((x) => x.repeats)).toEqual([12, 24, 36, 48]);
    expect(r.fabric.rounds[2]).toBe(f.rounds[2]);
  });

  it("counts the changes erased by every adjusted round", () => {
    const f = circle([["alto"], 12], [["alto"], 30], [["alto"], 60]);
    f.rounds[1]!.changes = { "0": "v" };
    f.rounds[2]!.changes = { "0": "v", "1": "v" };
    expect(done(adjustFrom(f, 1)).erased).toBe(3);
  });

  it("refuses a suggestion that passes the stitch limit", () => {
    // Vueltas planas de alto: la 41 lleva el total de 9840 a 10.332.
    const rounds = Array.from(
      { length: 40 },
      (_, i) => [["alto"], 12 * (i + 1)] as [["alto"], number],
    );
    const f = circle(...rounds, [["alto"], 12]);
    expect(flatten(f, 40)).toEqual(refused(STITCH_LIMIT));
    expect(adjustFrom(f, 40)).toEqual(refused(STITCH_LIMIT));
    expect(addRound(circle(...rounds))).toEqual(refused(STITCH_LIMIT));
  });
});

describe("progress", () => {
  const f = () => circle([["alto"], 12], [["alto"], 24], [["alto"], 36]);
  const progressOf = (r: Edit) => done(r).fabric.progress;

  it("goes back to the start of a changed round already worked", () => {
    expect(progressOf(setRepeats(at(f(), 2, 5), 1, 26))).toMatchObject({ round: 1, done: 0 });
    expect(progressOf(changeStitch(at(f(), 1, 5), 1, 0, "v", "one"))).toMatchObject({
      round: 1,
      done: 0,
    });
    expect(progressOf(setMotif(at(f(), 3), 2, ["bajo"]))).toMatchObject({ round: 2, done: 0 });
  });

  it("stays when the change is ahead", () => {
    expect(progressOf(setRepeats(at(f(), 1), 1, 26))).toMatchObject({ round: 1, done: 0 });
    expect(progressOf(setRepeats(at(f(), 0, 3), 1, 26))).toMatchObject({ round: 0, done: 3 });
    expect(progressOf(addRound(at(f(), 3)))).toMatchObject({ round: 3, done: 0 });
  });

  it("follows the first round that moves", () => {
    expect(progressOf(duplicateRound(at(f(), 1, 4), 1))).toMatchObject({ round: 1, done: 4 });
    expect(progressOf(duplicateRound(at(f(), 3), 0))).toMatchObject({ round: 1, done: 0 });
    expect(progressOf(deleteRound(at(f(), 2, 4), 0))).toMatchObject({ round: 0, done: 0 });
    expect(progressOf(deleteRound(at(f(), 3), 2))).toMatchObject({ round: 2, done: 0 });
  });
});
