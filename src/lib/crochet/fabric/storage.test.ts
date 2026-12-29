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
  rememberStep,
  saveFabric,
} from "./storage";
import { fabricThumb } from "../thumbnail";
import type { Fabric } from "./types";

vi.mock("../thumbnail", async (original) => {
  const real = await original<typeof import("../thumbnail")>();
  return { ...real, fabricThumb: vi.fn(real.fabricThumb) };
});
const draw = vi.mocked(fabricThumb);

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(() => {
  db = installFakeIndexedDB();
  draw.mockReset().mockReturnValue("data:dibujo");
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
      {
        id: "a",
        name: "Uno",
        shape: "circle",
        rounds: 2,
        updated: 5000,
        percent: 0,
        started: false,
        thumb: "data:dibujo",
      },
      {
        id: "b",
        name: "Prueba",
        shape: "rectangle",
        rounds: 1,
        updated: 3000,
        percent: 0,
        started: false,
        thumb: "data:dibujo",
      },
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

describe("fabric summaries", () => {
  const rows = (): Fabric => rect(10, [["bajo"], 10], [["bajo"], 10]);
  const at = (f: Fabric, round: number, done: number): Fabric => ({
    ...f,
    progress: { ...f.progress, round, done },
  });
  const first = async () => (await listFabrics())[0]!;

  it("guarda porcentaje y si empezó", async () => {
    const f = rows();
    await saveFabric("a", f);
    expect(await first()).toMatchObject({ percent: 0, started: false });
    await saveFabric("a", at(f, 1, 0));
    expect(await first()).toMatchObject({ percent: 50, started: true });
    await saveFabric("a", at(f, 2, 0));
    expect(await first()).toMatchObject({ percent: 100, started: true });
  });
  it("la cadena base o el anillo todavía no son puntos tejidos", async () => {
    await saveFabric("a", at(doily(), 0, 1));
    expect(await first()).toMatchObject({ percent: 0, started: false });
  });
  it("avanzar no rehace el dibujo", async () => {
    const f = rows();
    await saveFabric("avanza", f);
    await saveFabric("avanza", at(f, 1, 0));
    expect(draw).toHaveBeenCalledTimes(1);
    await saveFabric("avanza", { ...f, color: "#000000" });
    await saveFabric("avanza", { ...f, color: "#000000", rounds: [...f.rounds] });
    await saveFabric("avanza", { ...f, color: "#000000", rounds: [...f.rounds], foundation: 12 });
    expect(draw).toHaveBeenCalledTimes(4);
  });
  it("si no hay dibujo nuevo conserva el anterior", async () => {
    await saveFabric("falla", rows());
    draw.mockReturnValue(undefined);
    await saveFabric("falla", at(rows(), 1, 0));
    expect(await first()).toMatchObject({ thumb: "data:dibujo", percent: 50 });
  });
  it("un tejido borrado no deja su dibujo al siguiente", async () => {
    const f = rows();
    await saveFabric("borra", f);
    await deleteFabric("borra");
    draw.mockReturnValue(undefined);
    await saveFabric("borra", f);
    expect(await first()).not.toHaveProperty("thumb");
  });
  it("rememberStep no cambia updated", async () => {
    const now = vi.spyOn(Date, "now");
    now.mockReturnValue(1000);
    await saveFabric("a", rows());
    now.mockReturnValue(2000);
    await saveFabric("b", rows());
    now.mockReturnValue(9000);
    await rememberStep("a", "Fila 2 de 2");
    await rememberStep("nadie", "x");
    expect((await listFabrics()).map(({ id, updated, step }) => [id, updated, step])).toEqual([
      ["b", 2000, undefined],
      ["a", 1000, "Fila 2 de 2"],
    ]);
    await Promise.all([saveFabric("a", at(rows(), 1, 0)), rememberStep("a", "otro")]);
    expect((await listFabrics()).find((item) => item.id === "a")).toMatchObject({
      step: "otro",
      percent: 50,
    });
  });
  it("una biblioteca vieja, sin estos campos, se lee igual", async () => {
    const items = [{ id: "v", name: "Viejo", shape: "rectangle", rounds: 2, updated: 7 }];
    db.seed("tejidos:library", { active: "v", items });
    db.seed("tejido:v", rows());
    expect(await listFabrics()).toEqual(items);
    expect((await loadFabric()).id).toBe("v");
  });

  const old = { id: "v", name: "Viejo", shape: "rectangle", rounds: 2, updated: 7, step: "tejer" };
  const other = { ...old, id: "b", updated: 9 };
  const seedOld = () => {
    db.seed("tejidos:library", { active: "v", items: [other, old] });
    db.seed("tejido:v", at(rows(), 1, 0));
  };
  const items = () => (db.read("tejidos:library") as { items: unknown[] }).items;

  it.each([
    ["openFabric", () => openFabric("v")],
    ["loadFabric", () => loadFabric()],
  ])("%s completa un resumen de antes sin cambiar fecha, paso ni orden", async (_, open) => {
    seedOld();
    expect(await open()).not.toBeNull();
    expect(items()).toStrictEqual([
      other,
      { ...old, percent: 50, started: true, thumb: "data:dibujo" },
    ]);
    const written = db.read("tejidos:library");
    await open();
    expect(db.read("tejidos:library")).toBe(written);
  });
  it("un dibujo que falla no impide abrir ni reescribe cada vez", async () => {
    seedOld();
    draw.mockImplementation(() => {
      throw new Error("sin dibujo");
    });
    expect(await openFabric("v")).not.toBeNull();
    expect(items()[1]).toStrictEqual({ ...old, percent: 50, started: true });
    const written = db.read("tejidos:library");
    expect((await loadFabric()).fabric).not.toBeNull();
    expect(db.read("tejidos:library")).toBe(written);
  });
});

describe("fabric thumbnail", () => {
  const real = async () =>
    (await vi.importActual<typeof import("../thumbnail")>("../thumbnail")).fabricThumb;

  it("draws each stitch in the yarn of the work, at most 96 px a side", async () => {
    let stitches = 0;
    const ctx = {
      strokeStyle: "",
      scale() {},
      beginPath() {},
      moveTo() {},
      lineTo() {
        stitches++;
      },
      stroke() {},
    };
    const sizes: number[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      sizes.push(this.width, this.height);
      return "data:image/png;base64,x";
    });
    const thumb = await real();
    expect(thumb({ ...doily(), color: "#123456" })).toBe("data:image/png;base64,x");
    expect(Math.max(...sizes)).toBe(96);
    expect(stitches).toBe(36);
    expect(ctx.strokeStyle).toBe("#123456");
  });
  it("gives nothing without a canvas, and never throws", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const thumb = await real();
    expect(thumb(doily())).toBeUndefined();
  });
});
