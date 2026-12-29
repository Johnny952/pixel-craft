import { beforeEach, describe, expect, it } from "vitest";
import { installFakeIndexedDB } from "@/test/fake-indexeddb";
import { defaultProject } from "./defaults";
import { circle } from "./fabric/fixtures";
import { saveFabric } from "./fabric/storage";
import { readImport } from "./import-file";
import { adoptPattern } from "./recalculation";
import { saveProject } from "./storage";

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(() => {
  db = installFakeIndexedDB();
});

// jsdom's File has no text().
const file = (content: unknown) => {
  const text = typeof content === "string" ? content : JSON.stringify(content);
  return Object.assign(new File([text], "x.json"), { text: async () => text });
};
const fabric = () => circle([["alto"], 12]);
const stored = () =>
  structuredClone(
    ["library", "project:a", "tejidos:library", "tejido:a", "tejidos:unreadable"].map((key) =>
      db.read(key),
    ),
  );

describe("imported files", () => {
  it("are told apart as fabrics or grid projects", async () => {
    expect(await readImport(file(fabric()))).toEqual({ kind: "fabric", fabric: fabric() });
    const project = defaultProject();
    expect(await readImport(file(project))).toEqual({
      kind: "project",
      project: adoptPattern(project),
    });
  });
  it("come with their pattern already adopted", async () => {
    const found = await readImport(file(defaultProject()));
    expect(found).toMatchObject({ project: { pattern: { paletteEdited: true } } });
    expect(found).toHaveProperty("project.pattern.madeWith.photo");
  });
  it("moves progress past the end back to the end", async () => {
    const f = { ...fabric(), progress: { mode: "round", round: 9, done: 4 } };
    expect(await readImport(file(f))).toMatchObject({
      fabric: { progress: { round: 1, done: 0 } },
    });
  });
  it("are rejected when damaged, leaving what is stored as it was", async () => {
    await saveProject("a", defaultProject());
    await saveFabric("a", fabric());
    const before = stored();
    const outOfRange = fabric();
    outOfRange.rounds[0]!.changes = { "12": "v" };
    for (const content of ["{", {}, outOfRange, "null", "3"]) {
      await expect(readImport(file(content))).rejects.toThrow();
      expect(stored()).toEqual(before);
    }
  });
  it("are rejected over 75 MB without being read", async () => {
    const big = file(fabric());
    Object.defineProperty(big, "size", { value: 75 * 1024 * 1024 + 1 });
    await expect(readImport(big)).rejects.toThrow("75 MB");
  });
});
