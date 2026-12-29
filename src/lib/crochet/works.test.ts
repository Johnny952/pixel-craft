import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";
import { defaultProject, emptyProject } from "./defaults";
import { circle } from "./fabric/fixtures";
import { saveFabric } from "./fabric/storage";
import { rememberStep, saveProject } from "./storage";
import { continueWork, listWorks, type Work } from "./works";

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(() => {
  db = installFakeIndexedDB();
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const project = (name: string) => ({ ...defaultProject(), name });
const fabric = (name: string) => ({ ...circle([["alto"], 12]), name });

async function saveAt(time: number, save: () => Promise<void>) {
  vi.spyOn(Date, "now").mockReturnValue(time);
  await save();
}

async function saveBoth() {
  await saveAt(1000, () => saveProject("a", project("Manta")));
  await saveAt(2000, () => saveFabric("b", fabric("Tapete")));
  await saveAt(3000, () => saveProject("c", project("Gorro")));
}

const names = (works: Work[]) => works.map((work) => work.name);

describe("listWorks", () => {
  it("mezcla los dos modos, lo último primero", async () => {
    await saveBoth();
    const { works, unreadable, blocked } = await listWorks();
    expect(works.map(({ mode, id, name, updated }) => [mode, id, name, updated])).toEqual([
      ["image", "c", "Gorro", 3000],
      ["fabric", "b", "Tapete", 2000],
      ["image", "a", "Manta", 1000],
    ]);
    expect(unreadable).toEqual([]);
    expect(blocked).toBe(false);
  });
  it("conserva el avance y el paso de cada guardado", async () => {
    await saveAt(1000, () => saveProject("a", project("Manta")));
    await rememberStep("a", "medidas");
    expect((await listWorks()).works).toEqual([
      {
        mode: "image",
        id: "a",
        name: "Manta",
        updated: 1000,
        percent: 0,
        started: false,
        step: "medidas",
      },
    ]);
  });
  it("acepta guardados de antes, sin los campos nuevos", async () => {
    db.seed("library", {
      active: "a",
      items: [{ id: "a", name: "Vieja", cols: 4, rows: 4, updated: 5 }],
    });
    expect((await listWorks()).works).toStrictEqual([
      { mode: "image", id: "a", name: "Vieja", updated: 5 },
    ]);
  });
  it("está vacía en la primera visita", async () => {
    expect(await listWorks()).toEqual({ works: [], unreadable: [], blocked: false });
  });
  it.each([
    ["fabric", "tejidos:library", {}, ["Gorro", "Manta"]],
    ["fabric", "tejidos:library", { active: null, items: [null] }, ["Gorro", "Manta"]],
    ["image", "library", "basura", ["Tapete"]],
  ])("si la lista de %s está dañada, muestra el otro modo", async (mode, key, value, shown) => {
    await saveBoth();
    db.seed(key, value);
    const result = await listWorks();
    expect(names(result.works)).toEqual(shown);
    expect(result.unreadable).toEqual([mode]);
    expect(result.blocked).toBe(false);
  });
  it.each(["open", "read"] as const)(
    "almacenamiento bloqueado (%s): blocked, sin lanzar",
    async (failure) => {
      await saveBoth();
      db.fail[failure] = true;
      await expect(listWorks()).resolves.toEqual({ works: [], unreadable: [], blocked: true });
    },
  );
});

describe("continueWork", () => {
  const work = (id: string, mode: Work["mode"], updated: number): Work => ({
    mode,
    id,
    name: id,
    updated,
  });

  it("elige lo último de cualquier modo, sin tocar la lista", () => {
    const works = [work("a", "image", 1), work("b", "fabric", 3), work("c", "image", 2)];
    const before = [...works];
    expect(continueWork(works)).toBe(before[1]);
    expect(works).toEqual(before);
  });
  it("sin guardados es null", () => {
    expect(continueWork([])).toBeNull();
  });
});

describe("continueWork", () => {
  it("deja fuera un proyecto nuevo sin tocar, pero lo lista", async () => {
    await saveAt(1000, () => saveProject("a", project("Manta")));
    await saveAt(2000, () => saveProject("b", emptyProject()));
    const { works } = await listWorks();
    expect(works).toHaveLength(2);
    expect(continueWork(works)?.id).toBe("a");
    expect(continueWork(works.filter((work) => work.id === "b"))).toBeNull();
  });
  it("cuenta como trabajo el que solo cambió de nombre", async () => {
    await saveAt(1000, () => saveProject("a", { ...emptyProject(), name: "Bufanda" }));
    expect(continueWork((await listWorks()).works)?.name).toBe("Bufanda");
  });
});
