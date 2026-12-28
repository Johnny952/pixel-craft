import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addRound, deleteRound, setRepeats, type Edit } from "@/lib/crochet/fabric/edit";
import { expand } from "@/lib/crochet/fabric/expand";
import { circle } from "@/lib/crochet/fabric/fixtures";
import { setMode } from "@/lib/crochet/fabric/steps";
import { listFabrics, saveFabric } from "@/lib/crochet/fabric/storage";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";
import { useFabric } from "./use-fabric";

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(() => {
  vi.useFakeTimers();
  db = installFakeIndexedDB();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const start = async () => {
  const h = renderHook(() => useFabric());
  await wait();
  return h;
};
/** Cinco vueltas planas. */
const named = (name: string): Fabric => ({
  ...circle([["alto"], 12], [["alto"], 24], [["alto"], 36], [["alto"], 48], [["alto"], 60]),
  name,
});
const fabricOf = (id: string) => db.read(`tejido:${id}`) as Fabric | undefined;
const stored = (id: string) => fabricOf(id)?.name;

type Hook = Awaited<ReturnType<typeof start>>["result"];
/** Starts with "Manta" stored as `a` and open. */
const withFabric = async () => {
  await saveFabric("a", named("Manta"));
  return start();
};
const rename = (result: Hook, name: string) =>
  act(() => result.current.design((f) => ({ ...f, name })));
const repeats = (result: Hook, round: number, n: number) =>
  act(() =>
    result.current.design((f) => {
      const edit = setRepeats(f, round, n);
      return edit.ok ? edit.fabric : f;
    }),
  );
const open = async (result: Hook, id: string) => {
  let opened: boolean | undefined;
  await act(async () => {
    opened = await result.current.open(id);
  });
  return opened;
};
const create = async (result: Hook, f: Fabric) => {
  let created: boolean | undefined;
  await act(async () => {
    created = await result.current.create(f);
  });
  return created;
};
const flush = async (result: Hook) => {
  let ok: boolean | undefined;
  await act(async () => {
    ok = await result.current.flush();
  });
  return ok;
};

describe("useFabric", () => {
  it("is choosing when there is no fabric, and does nothing until there is one", async () => {
    const { result } = renderHook(() => useFabric());
    expect(result.current.choosing).toBe(false);
    await wait();
    expect(result.current.choosing).toBe(true);
    expect(result.current.fabric).toBeNull();
    rename(result, "Nada");
    act(() => result.current.track((f) => ({ ...f, workedSeconds: 1 })));
    act(() => result.current.undo());
    expect(result.current.fabric).toBeNull();
    expect(await flush(result)).toBe(true);
    expect(await listFabrics()).toEqual([]);
  });

  it("loads the stored fabric", async () => {
    await saveFabric("a", named("Manta"));
    const { result } = renderHook(() => useFabric());
    expect(result.current.choosing).toBe(false);
    await wait();
    expect(result.current.choosing).toBe(false);
    expect(result.current.id).toBe("a");
    expect(result.current.fabric?.name).toBe("Manta");
    expect(result.current.saved).toBe("saved");
    expect(result.current.canUndo).toBe(false);
  });

  it("saves a change after a pause", async () => {
    const { result } = await withFabric();
    rename(result, "Tapete");
    expect(result.current.saved).toBe("saving");
    await wait(599);
    expect(stored("a")).toBe("Manta");
    await wait(1);
    expect(stored("a")).toBe("Tapete");
    expect(result.current.saved).toBe("saved");
  });

  it("an idle tab does not overwrite newer work from another tab", async () => {
    const { result } = await withFabric();
    await saveFabric("a", named("Nuevo"));
    await wait(1000);
    window.dispatchEvent(new Event("pagehide"));
    await wait();
    expect(stored("a")).toBe("Nuevo");
    expect(result.current.saved).toBe("saved");
  });

  it("leaving the page saves a change that was still waiting", async () => {
    await withFabric().then(({ result }) => rename(result, "Prisa"));
    window.dispatchEvent(new Event("pagehide"));
    await wait();
    expect(stored("a")).toBe("Prisa");
  });

  it("a change made just before reloading is still there", async () => {
    const h = await withFabric();
    act(() =>
      h.result.current.track((f) => ({
        ...f,
        workedSeconds: 90,
        progress: { ...f.progress, round: 2 },
      })),
    );
    // The browser drops the save that starts while the page unloads.
    db.fail.commit = true;
    window.dispatchEvent(new Event("pagehide"));
    await wait();
    h.unmount();
    db.fail.commit = false;
    const { result } = await start();
    expect(result.current.fabric?.progress.round).toBe(2);
    expect(result.current.fabric?.workedSeconds).toBe(90);
    expect(fabricOf("a")?.progress.round).toBe(2);
    expect(result.current.saved).toBe("saved");
  });

  it("reloading with nothing pending leaves nothing behind", async () => {
    const h = await withFabric();
    const before = localStorage.length;
    window.dispatchEvent(new Event("pagehide"));
    await wait();
    expect(localStorage.length).toBe(before);
    h.unmount();
  });

  it("says so when saving fails, flush tells, and saves on the next change", async () => {
    const { result } = await withFabric();
    expect(await flush(result)).toBe(true);
    db.fail.commit = true;
    rename(result, "A");
    expect(await flush(result)).toBe(false);
    expect(result.current.saved).toBe("error");
    db.fail.commit = false;
    rename(result, "B");
    await wait(600);
    expect(result.current.saved).toBe("saved");
    expect(stored("a")).toBe("B");
  });

  it("never writes over a fabric it failed to read", async () => {
    await saveFabric("a", named("Intacto"));
    db.fail.read = true;
    const { result } = await start();
    expect(result.current.loaded).toBe(true);
    expect(result.current.saved).toBe("blocked");
    db.fail.read = false;
    expect(await create(result, named("Otro"))).toBe(true);
    rename(result, "Encima");
    await wait(600);
    window.dispatchEvent(new Event("pagehide"));
    await wait();
    expect(await flush(result)).toBe(false);
    expect(await listFabrics()).toHaveLength(1);
    expect(stored("a")).toBe("Intacto");
    expect(result.current.saved).toBe("blocked");
  });

  it("works in memory when the browser storage is blocked", async () => {
    db.fail.open = true;
    const { result } = await start();
    expect(result.current.choosing).toBe(true);
    expect(await create(result, named("Gorro"))).toBe(true);
    expect(result.current.choosing).toBe(false);
    expect(result.current.fabric?.name).toBe("Gorro");
    expect(result.current.saved).toBe("blocked");
    rename(result, "Gorro 2");
    expect(result.current.canUndo).toBe(true);
    expect(await flush(result)).toBe(false);
  });

  it("does not count a new fabric as kept when the storage is blocked", async () => {
    db.fail.open = true;
    const { result } = await start();
    await create(result, named("Gorro"));
    expect(await flush(result)).toBe(false);
  });

  it("tells there is an unreadable copy until it is discarded", async () => {
    await saveFabric("a", named("Manta"));
    db.seed("tejido:a", { roto: true });
    const { result } = await start();
    expect(result.current.unreadable).toBe(true);
    expect(result.current.choosing).toBe(true);
    await act(() => result.current.discardUnreadable());
    expect(result.current.unreadable).toBe(false);
    expect(db.read("tejidos:unreadable")).toBeUndefined();
  });
});

describe("several fabrics", () => {
  it("a new fabric is stored apart and is the one that opens next time", async () => {
    const { result, unmount } = await withFabric();
    expect(await create(result, named("Gorro"))).toBe(true);
    expect(result.current.fabric?.name).toBe("Gorro");
    expect(result.current.saved).toBe("saved");
    expect(stored("a")).toBe("Manta");
    expect(stored(result.current.id)).toBe("Gorro");
    unmount();
    expect((await start()).result.current.fabric?.name).toBe("Gorro");
  });

  it("opening another fabric first saves what was pending, each in its place", async () => {
    const { result } = await withFabric();
    await saveFabric("b", named("Gorro"));
    rename(result, "Manta azul");
    expect(await open(result, "b")).toBe(true);
    await wait(1000);
    expect(result.current.id).toBe("b");
    expect(result.current.fabric?.name).toBe("Gorro");
    expect(stored("a")).toBe("Manta azul");
    expect(stored("b")).toBe("Gorro");
  });

  it("opening the fabric on screen keeps what was pending", async () => {
    const { result } = await withFabric();
    rename(result, "Manta azul");
    expect(await open(result, "a")).toBe(true);
    expect(result.current.fabric?.name).toBe("Manta azul");
    expect(result.current.canUndo).toBe(false);
  });

  it("ignores a change that arrives late from the previous fabric", async () => {
    const { result } = await withFabric();
    await saveFabric("b", named("Gorro"));
    const { design, track } = result.current;
    await open(result, "b");
    act(() => design((f) => ({ ...f, name: "Tarde" })));
    act(() => track((f) => ({ ...f, workedSeconds: 5 })));
    await wait(600);
    expect(result.current.fabric).toEqual(named("Gorro"));
    expect(stored("b")).toBe("Gorro");
  });

  it("stays in the fabric when the other one is damaged, and says there is a copy", async () => {
    const { result } = await withFabric();
    await saveFabric("b", named("Gorro"));
    db.seed("tejido:b", { roto: true });
    expect(await open(result, "b")).toBe(false);
    expect(result.current.id).toBe("a");
    expect(result.current.unreadable).toBe(true);
  });

  it("stays in the fabric when the other one is gone", async () => {
    const { result } = await withFabric();
    expect(await open(result, "nada")).toBe(false);
    expect(result.current.id).toBe("a");
    expect(result.current.unreadable).toBe(false);
  });

  it("stays in the fabric when the new one cannot be stored", async () => {
    const { result } = await withFabric();
    db.fail.commit = true;
    expect(await create(result, named("Gorro"))).toBe(false);
    expect(result.current.id).toBe("a");
    expect(result.current.fabric?.name).toBe("Manta");
  });
});

describe("undo and redo", () => {
  it("goes back and forth through the rounds, and a new design drops what could be redone", async () => {
    const { result } = await withFabric();
    const first = result.current.fabric!.rounds;
    repeats(result, 4, 66);
    const second = result.current.fabric!.rounds;
    repeats(result, 4, 72);
    const third = result.current.fabric!.rounds;
    expect(result.current.canRedo).toBe(false);

    act(() => result.current.undo());
    expect(result.current.fabric!.rounds).toEqual(second);
    act(() => result.current.undo());
    expect(result.current.fabric!.rounds).toEqual(first);
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.redo());
    expect(result.current.fabric!.rounds).toEqual(second);
    act(() => result.current.redo());
    expect(result.current.fabric!.rounds).toEqual(third);
    expect(result.current.canRedo).toBe(false);

    act(() => result.current.undo());
    expect(result.current.canRedo).toBe(true);
    repeats(result, 4, 78);
    expect(result.current.canRedo).toBe(false);
    act(() => result.current.redo());
    expect(result.current.fabric!.rounds[4]!.repeats).toBe(78);
  });

  it("saves what undo and redo leave on screen", async () => {
    const { result } = await withFabric();
    rename(result, "Tapete");
    await wait(600);
    act(() => result.current.undo());
    await wait(600);
    expect(stored("a")).toBe("Manta");
    act(() => result.current.redo());
    await wait(600);
    expect(stored("a")).toBe("Tapete");
  });

  it("undo keeps the progress, the notes and the time", async () => {
    const { result } = await withFabric();
    act(() => result.current.track((f) => ({ ...f, progress: { ...f.progress, round: 1 } })));
    const before = result.current.fabric!.rounds;
    repeats(result, 4, 66);
    act(() =>
      result.current.track((f) => ({
        ...f,
        progress: { ...f.progress, round: 2 },
        lineNotes: { v3: { text: "Ojo aquí" } },
        workedSeconds: (f.workedSeconds ?? 0) + 60,
      })),
    );
    act(() => result.current.undo());
    expect(result.current.fabric!.rounds).toEqual(before);
    expect(result.current.fabric!.progress).toEqual({ mode: "round", round: 2, done: 0 });
    expect(result.current.fabric!.lineNotes).toEqual({ v3: { text: "Ojo aquí" } });
    expect(result.current.fabric!.workedSeconds).toBe(60);
    act(() => result.current.redo());
    expect(result.current.fabric!.rounds[4]!.repeats).toBe(66);
    expect(result.current.fabric!.progress.round).toBe(2);
    expect(result.current.fabric!.workedSeconds).toBe(60);
  });

  const edit = (result: Hook, fn: (f: Fabric) => Edit) =>
    act(() =>
      result.current.design((f) => {
        const done = fn(f);
        return done.ok ? done.fabric : f;
      }),
    );
  const note = (result: Hook, id: string, text: string | null) =>
    act(() =>
      result.current.track((f) => {
        const lineNotes = { ...f.lineNotes };
        if (text === null) delete lineNotes[id];
        else lineNotes[id] = { text };
        return { ...f, lineNotes };
      }),
    );
  const ids = (result: Hook) => result.current.fabric!.rounds.map((r) => r.id);
  const notes = (result: Hook) => result.current.fabric!.lineNotes ?? {};

  it("a deleted round comes back with its note, and leaves it behind when deleted again", async () => {
    const { result } = await withFabric();
    note(result, "v3", "Ojo aquí");
    edit(result, (f) => deleteRound(f, 2));
    expect(notes(result)).toEqual({});
    act(() => result.current.undo());
    expect(ids(result)).toContain("v3");
    expect(notes(result)).toEqual({ v3: { text: "Ojo aquí" } });
    act(() => result.current.redo());
    expect(ids(result)).not.toContain("v3");
    expect(notes(result)).toEqual({});
    act(() => result.current.undo());
    expect(notes(result)).toEqual({ v3: { text: "Ojo aquí" } });
  });

  it("undoing an added round leaves no note behind, and redo brings both back", async () => {
    const { result } = await withFabric();
    edit(result, addRound);
    const added = ids(result)[5]!;
    note(result, added, "Nueva");
    act(() => result.current.undo());
    expect(ids(result)).not.toContain(added);
    expect(notes(result)).toEqual({});
    act(() => result.current.redo());
    expect(ids(result)).toContain(added);
    expect(notes(result)).toEqual({ [added]: { text: "Nueva" } });
  });

  it("undo leaves the notes of the rounds that stay as they are now", async () => {
    const { result } = await withFabric();
    note(result, "v1", "Antes");
    note(result, "v2", "Borrar");
    repeats(result, 4, 66);
    note(result, "v1", "Después");
    note(result, "v2", null);
    act(() => result.current.undo());
    expect(notes(result)).toEqual({ v1: { text: "Después" } });
    note(result, "v1", null);
    act(() => result.current.redo());
    expect(notes(result)).toEqual({});
  });

  it("design, undo and redo go back to the first changed round already worked", async () => {
    const { result } = await withFabric();
    const advance = () =>
      act(() => result.current.track((f) => ({ ...f, progress: { ...f.progress, round: 4 } })));
    advance();
    // Without the help of `commit`: the hook rewinds by itself.
    act(() =>
      result.current.design((f) => ({
        ...f,
        rounds: f.rounds.map((r, i) => (i === 1 ? { ...r, repeats: 30 } : r)),
      })),
    );
    expect(result.current.fabric!.progress.round).toBe(1);
    advance();
    act(() => result.current.undo());
    expect(result.current.fabric!.progress.round).toBe(1);
    advance();
    act(() => result.current.redo());
    expect(result.current.fabric!.progress.round).toBe(1);
  });

  describe("the progress an edit took back", () => {
    const at = (result: Hook) => result.current.fabric!.progress;
    const knit = (result: Hook, round: number, done = 0) =>
      act(() => result.current.track((f) => ({ ...f, progress: { mode: "stitch", round, done } })));

    const byRound = (result: Hook) =>
      act(() => result.current.track((f) => ({ ...f, progress: setMode(f, expand(f), "round") })));

    it("returns with undo when nothing was knitted since", async () => {
      const { result } = await withFabric();
      knit(result, 4, 7);
      repeats(result, 1, 30);
      expect(at(result)).toEqual({ mode: "stitch", round: 1, done: 0 });
      act(() => result.current.undo());
      expect(at(result)).toEqual({ mode: "stitch", round: 4, done: 7 });
    });

    it("keeps the current mode, time and notes", async () => {
      const { result } = await withFabric();
      knit(result, 4, 7);
      repeats(result, 1, 30);
      act(() =>
        result.current.track((f) => ({
          ...f,
          progress: { ...f.progress, mode: "group" },
          workedSeconds: 90,
        })),
      );
      act(() => result.current.undo());
      expect(at(result)).toEqual({ mode: "group", round: 4, done: 7 });
      expect(result.current.fabric!.workedSeconds).toBe(90);
    });

    it("returns to the exact stitch after a mode change moved it to the start of its step", async () => {
      const { result } = await withFabric();
      knit(result, 1, 7);
      repeats(result, 4, 40); // not worked yet: the position stays
      byRound(result);
      expect(at(result)).toEqual({ mode: "round", round: 1, done: 0 });
      act(() => result.current.undo());
      expect(at(result)).toEqual({ mode: "round", round: 1, done: 7 });
    });

    it("counts what is knitted after a mode change", async () => {
      const { result } = await withFabric();
      knit(result, 1, 7);
      repeats(result, 4, 40);
      byRound(result);
      act(() =>
        result.current.track((f) => ({ ...f, progress: { ...f.progress, round: 2, done: 0 } })),
      );
      act(() => result.current.undo());
      expect(at(result)).toEqual({ mode: "round", round: 2, done: 0 });
    });

    it("does not return after knitting on", async () => {
      const { result } = await withFabric();
      knit(result, 4, 7);
      repeats(result, 1, 30);
      knit(result, 1, 3);
      act(() => result.current.undo());
      expect(at(result)).toEqual({ mode: "stitch", round: 1, done: 0 });
    });

    it("returns step by step when two edits are undone in a row", async () => {
      const { result } = await withFabric();
      knit(result, 4, 7);
      repeats(result, 2, 40);
      await wait(1000); // so that the two edits do not merge
      repeats(result, 1, 30);
      expect(at(result).round).toBe(1);
      act(() => result.current.undo());
      expect(at(result)).toMatchObject({ round: 2, done: 0 });
      act(() => result.current.undo());
      expect(at(result)).toMatchObject({ round: 4, done: 7 });
    });

    it("does not return at any step when something was knitted after the edits", async () => {
      const { result } = await withFabric();
      knit(result, 4, 7);
      repeats(result, 1, 30);
      repeats(result, 1, 36);
      knit(result, 1, 3);
      act(() => result.current.undo());
      expect(at(result)).toEqual({ mode: "stitch", round: 1, done: 0 });
      act(() => result.current.undo());
      expect(at(result)).toEqual({ mode: "stitch", round: 1, done: 0 });
      // Redo takes back the undos, after which nothing was knitted.
      act(() => result.current.redo());
      act(() => result.current.redo());
      expect(at(result)).toEqual({ mode: "stitch", round: 1, done: 3 });
    });

    it("does not return with redo what was marked before knitting on", async () => {
      const { result } = await withFabric();
      repeats(result, 1, 30);
      knit(result, 4, 7);
      act(() => result.current.undo());
      expect(at(result)).toMatchObject({ round: 1, done: 0 });
      knit(result, 1, 3);
      act(() => result.current.redo());
      expect(at(result)).toMatchObject({ round: 1, done: 0 });
    });

    it("goes back again with redo and returns with another undo", async () => {
      const { result } = await withFabric();
      knit(result, 4, 7);
      repeats(result, 1, 30);
      act(() => result.current.undo());
      act(() => result.current.redo());
      expect(at(result)).toMatchObject({ round: 1, done: 0 });
      act(() => result.current.undo());
      expect(at(result)).toMatchObject({ round: 4, done: 7 });
    });
  });

  it("a function that returns the same fabric leaves no history and saves nothing", async () => {
    const { result } = await withFabric();
    rename(result, "Tapete");
    await wait(600);
    act(() => result.current.undo());
    await wait(600);
    await saveFabric("a", named("Otra pestaña"));
    const shown = result.current.fabric;
    act(() => result.current.design((f) => f));
    act(() => result.current.track((f) => f));
    await wait(600);
    expect(result.current.fabric).toBe(shown);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);
    expect(result.current.saved).toBe("saved");
    expect(stored("a")).toBe("Otra pestaña");
  });

  it("changes of name, colour or size less than 600 ms apart count as one", async () => {
    await saveFabric("a", named("Manta"));
    const { result } = renderHook(() => useFabric(), { wrapper: StrictMode });
    await wait();
    rename(result, "T");
    await wait(599);
    act(() => result.current.design((f) => ({ ...f, color: "#000000" })));
    await wait(599);
    act(() => result.current.design((f) => ({ ...f, gaugeCm: 1, stitchHeight: 110 })));
    await wait(600);
    rename(result, "Tapete");

    act(() => result.current.undo());
    expect(result.current.fabric).toMatchObject({ name: "T", color: "#000000", gaugeCm: 1 });
    act(() => result.current.undo());
    expect(result.current.fabric).toEqual(named("Manta"));
    expect(result.current.canUndo).toBe(false);
  });

  it("a change of rounds is always its own step", async () => {
    const { result } = await withFabric();
    rename(result, "A");
    repeats(result, 4, 66);
    repeats(result, 4, 72);
    rename(result, "B");
    const state = () => [result.current.fabric!.name, result.current.fabric!.rounds[4]!.repeats];
    act(() => result.current.undo());
    expect(state()).toEqual(["A", 72]);
    act(() => result.current.undo());
    expect(state()).toEqual(["A", 66]);
    act(() => result.current.undo());
    expect(state()).toEqual(["A", 60]);
    act(() => result.current.undo());
    expect(state()).toEqual(["Manta", 60]);
  });

  it("a change right after undo does not merge with the one before", async () => {
    const { result } = await withFabric();
    rename(result, "A");
    await wait(600);
    rename(result, "B");
    act(() => result.current.undo());
    rename(result, "C");
    act(() => result.current.undo());
    expect(result.current.fabric!.name).toBe("A");
  });

  it("keeps up to 100 states", async () => {
    const { result } = await withFabric();
    for (let n = 1; n <= 101; n++) repeats(result, 4, 60 + n);
    let steps = 0;
    while (result.current.canUndo) {
      act(() => result.current.undo());
      steps++;
    }
    expect(steps).toBe(100);
    expect(result.current.fabric!.rounds[4]!.repeats).toBe(61);
  });

  it("opening and creating empty the history", async () => {
    const { result } = await withFabric();
    await saveFabric("b", named("Gorro"));
    rename(result, "A");
    act(() => result.current.undo());
    rename(result, "B");
    await open(result, "b");
    expect([result.current.canUndo, result.current.canRedo]).toEqual([false, false]);
    rename(result, "C");
    await create(result, named("Nuevo"));
    expect([result.current.canUndo, result.current.canRedo]).toEqual([false, false]);
  });
});
