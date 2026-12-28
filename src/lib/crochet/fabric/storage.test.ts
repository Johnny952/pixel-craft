import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";
import { defaultProject } from "../defaults";
import { readImport } from "../import-file";
import { listProjects, saveProject } from "../storage";
import { circle, rect } from "./fixtures";
import {
  deleteFabric,
  discardUnreadableFabric,
  downloadUnreadableFabrics,
  exportFabric,
  fabricUnsaved,
  listFabrics,
  loadFabric,
  openFabric,
  saveFabric,
} from "./storage";
import type { Fabric } from "./types";

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(() => {
  db = installFakeIndexedDB();
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});

const doily = (name = "Tapete"): Fabric => ({ ...circle([["alto"], 12], [["alto"], 24]), name });
const broken = () => ({ ...doily(), color: "rojo" });
const advanced = (f: Fabric, done: number): Fabric => ({ ...f, progress: { ...f.progress, done } });

describe("fabrics apart from grid projects", () => {
  it("never touches the grid keys", async () => {
    await saveProject("a", { ...defaultProject(), name: "Manta" });
    db.seed("current", { old: true });
    db.seed("unreadable", [{ grid: true }]);
    const keys = ["library", "current", "project:a", "unreadable"];
    const grid = () => structuredClone(keys.map((key) => db.read(key)));
    const before = grid();
    const projects = await listProjects();

    await saveFabric("a", doily(), true);
    await loadFabric();
    db.seed("tejido:a", broken());
    await openFabric("a");
    await discardUnreadableFabric();
    await saveFabric("b", doily());
    await deleteFabric("b");

    expect(grid()).toEqual(before);
    expect(await listProjects()).toEqual(projects);
  });
  it("is empty on the first visit", async () => {
    expect(await loadFabric()).toEqual({ id: null, fabric: null, unreadable: false });
    expect(await listFabrics()).toEqual([]);
  });
  it("refuses to overwrite a good fabric with one it could not load back", async () => {
    await saveFabric("a", doily("Bueno"));
    await expect(saveFabric("a", broken())).rejects.toThrow();
    expect((await openFabric("a"))?.name).toBe("Bueno");
  });
});

describe("several fabrics", () => {
  it("loads the active one", async () => {
    await saveFabric("a", doily("Uno"));
    await saveFabric("b", doily("Dos"));
    expect(await loadFabric()).toEqual({ id: "a", fabric: doily("Uno"), unreadable: false });
    await saveFabric("b", doily("Dos"), true);
    expect((await loadFabric()).id).toBe("b");
    await openFabric("a");
    expect((await loadFabric()).id).toBe("a");
  });
  it("lists shape, rounds and date, latest change first", async () => {
    const now = vi.spyOn(Date, "now");
    now.mockReturnValue(1000);
    await saveFabric("a", doily("Uno"));
    now.mockReturnValue(3000);
    await saveFabric("b", rect(10, [["bajo"], 10]));
    expect((await listFabrics()).map((item) => item.id)).toEqual(["b", "a"]);
    now.mockReturnValue(5000);
    await saveFabric("a", doily("Uno"));
    expect(await listFabrics()).toEqual([
      { id: "a", name: "Uno", shape: "circle", rounds: 2, updated: 5000 },
      { id: "b", name: "Prueba", shape: "rectangle", rounds: 1, updated: 3000 },
    ]);
  });
  it("deleting the active one leaves the other", async () => {
    await saveFabric("a", doily("Uno"));
    await saveFabric("b", doily("Dos"));
    await deleteFabric("a");
    expect((await listFabrics()).map((item) => item.name)).toEqual(["Dos"]);
    expect(db.read("tejido:a")).toBeUndefined();
    expect(await loadFabric()).toEqual({ id: null, fabric: null, unreadable: false });
    expect(await openFabric("b")).toEqual(doily("Dos"));
    expect((await loadFabric()).id).toBe("b");
  });
  it("drops from the list a fabric that is no longer there", async () => {
    await saveFabric("a", doily());
    db.seed("tejido:a", undefined);
    expect(await openFabric("a")).toBeNull();
    expect(await listFabrics()).toEqual([]);
    expect((await loadFabric()).unreadable).toBe(false);
  });
});

describe("a damaged fabric", () => {
  it("is set aside until it is discarded", async () => {
    await saveFabric("x", doily());
    db.seed("tejido:x", broken());
    expect(await loadFabric()).toEqual({ id: null, fabric: null, unreadable: true });
    expect(db.read("tejidos:unreadable")).toEqual([broken()]);
    expect(await listFabrics()).toEqual([]);
    await saveFabric("y", doily("Nuevo"));
    expect(await loadFabric()).toMatchObject({ id: "y", unreadable: true });
    expect(db.read("tejidos:unreadable")).toEqual([broken()]);
    await discardUnreadableFabric();
    expect(db.read("tejidos:unreadable")).toBeUndefined();
    expect((await loadFabric()).unreadable).toBe(false);
  });
  it("keeps earlier copies", async () => {
    db.seed("tejidos:unreadable", [{ first: true }]);
    await saveFabric("x", doily());
    db.seed("tejido:x", broken());
    await openFabric("x");
    expect(db.read("tejidos:unreadable")).toEqual([{ first: true }, broken()]);
  });
  it("stays where it is when it cannot be set aside", async () => {
    await saveFabric("x", doily());
    db.seed("tejido:x", broken());
    db.fail.commit = true;
    await expect(loadFabric()).rejects.toThrow("disk full");
    expect(db.read("tejido:x")).toEqual(broken());
    expect(db.openConnections()).toBe(0);
  });
});

describe("changes kept while the page closes", () => {
  it("are kept, read, merged and forgotten", () => {
    const f = doily();
    fabricUnsaved.keep("a", f, advanced(f, 5));
    const raw = fabricUnsaved.read("a")!;
    expect(localStorage.getItem("tejido-unsaved:a")).toBe(raw);
    expect(raw).not.toContain("motif");
    expect(fabricUnsaved.merge(f, raw)).toEqual(advanced(f, 5));
    fabricUnsaved.forget("a");
    expect(fabricUnsaved.read("a")).toBeNull();
  });
  it("are added when the fabric loads, and stored", async () => {
    const f = doily();
    await saveFabric("a", f);
    fabricUnsaved.keep("a", f, advanced(f, 5));
    expect((await loadFabric()).fabric).toEqual(advanced(f, 5));
    expect(db.read("tejido:a")).toEqual(advanced(f, 5));
    expect(localStorage.length).toBe(0);
  });
  it("damaged or invalid ones give null and the stored fabric opens", async () => {
    const f = doily();
    await saveFabric("a", f);
    expect(fabricUnsaved.merge(f, "{roto")).toBeNull();
    expect(fabricUnsaved.merge(f, '{"changed":{"color":"rojo"},"removed":[]}')).toBeNull();
    localStorage.setItem("tejido-unsaved:a", "{roto");
    expect(await openFabric("a")).toEqual(f);
    expect(localStorage.length).toBe(0);
  });
  it("go away with the saved or deleted fabric", async () => {
    const f = doily();
    await saveFabric("a", f);
    fabricUnsaved.keep("a", f, advanced(f, 5));
    await saveFabric("a", advanced(f, 7));
    expect(localStorage.length).toBe(0);
    fabricUnsaved.keep("a", f, advanced(f, 5));
    await deleteFabric("a");
    expect(localStorage.length).toBe(0);
  });
});

describe("exporting", () => {
  it("gives a file that reads back as the same fabric", async () => {
    vi.useFakeTimers();
    let blob: Blob | undefined;
    let name = "";
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blob = b as Blob;
      return "blob:x";
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
    });
    const f: Fabric = {
      ...doily("Mi tapete"),
      lineNotes: { v1: { text: "Ojo" } },
      workedSeconds: 30,
    };
    f.rounds[1]!.changes = { "3": "abanico" };
    exportFabric(f);
    vi.runAllTimers();
    expect(name).toBe("Mi_tapete.json");
    vi.useRealTimers();
    // jsdom's Blob has no text().
    const text = await new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result as string);
      reader.readAsText(blob!);
    });
    const exported = Object.assign(new File([text], name), { text: async () => text });
    expect(await readImport(exported)).toEqual({ kind: "fabric", fabric: f });
  });
});

describe("fabrics that could not be read", () => {
  it("downloads one file for each set-aside record", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const blobs: Blob[] = [];
    const names: string[] = [];
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blobs.push(b as Blob);
      return "blob:x";
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    const copies = [{ name: "Roto", rounds: 3 }, "otro"];
    db.seed("tejidos:unreadable", copies);
    await downloadUnreadableFabrics();
    vi.runAllTimers();
    vi.useRealTimers();
    expect(names).toEqual(["tejido_no_leido_1.json", "tejido_no_leido_2.json"]);
    const texts = await Promise.all(
      blobs.map(
        (blob) =>
          new Promise<string>((done) => {
            const reader = new FileReader();
            reader.onload = () => done(String(reader.result));
            reader.readAsText(blob);
          }),
      ),
    );
    expect(texts.map((t) => JSON.parse(t))).toEqual(copies);
    expect(db.read("tejidos:unreadable")).toEqual(copies);
  });

  it("does nothing when no record was set aside", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await downloadUnreadableFabrics();
    expect(click).not.toHaveBeenCalled();
  });
});
