import { emptyProject, uid } from "@/lib/crochet/defaults";
import { fabricStarted, openFabric, saveFabric } from "@/lib/crochet/fabric/storage";
import type { Imported } from "@/lib/crochet/import-file";
import { workLink } from "@/lib/crochet/routes";
import { loadProject, openProject, projectStarted, saveProject } from "@/lib/crochet/storage";
import type { Work } from "@/lib/crochet/works";
import { keepPaletteChoice } from "@/hooks/use-project";

export type WorkLink = ReturnType<typeof workLink>;

/** Makes a saved work the open one and says where to show it; null if it can no longer be read. */
export async function openWork(work: Work): Promise<WorkLink | null> {
  let started: boolean;
  if (work.mode === "image") {
    const { id, project } = await openProject(work.id);
    if (!project || id !== work.id) return null;
    started = projectStarted(project);
  } else {
    const fabric = await openFabric(work.id);
    if (!fabric) return null;
    started = fabricStarted(fabric);
  }
  // A summary written by an earlier version does not say whether there is progress.
  return workLink({ ...work, started: work.started ?? started });
}

/** Saves an imported file as another work of its own mode, and says where to show it. */
export async function storeImport(found: Imported): Promise<WorkLink> {
  const work = { id: uid(), name: "", updated: Date.now() };
  if (found.kind === "project") {
    await saveProject(work.id, found.project, true);
    keepPaletteChoice();
    return workLink({
      ...work,
      mode: "image",
      started: projectStarted(found.project),
      step: "foto",
    });
  }
  await saveFabric(work.id, found.fabric, true);
  return workLink({
    ...work,
    mode: "fabric",
    started: fabricStarted(found.fabric),
    step: "vueltas",
  });
}

/** Compares saved data, whatever the order of the keys. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) =>
    same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

/** A new project for a photo: the open one if nothing was done to it, else another one. */
export async function startFromImage(): Promise<void> {
  const { project } = await loadProject();
  if (project && same(project, emptyProject())) return;
  await saveProject(uid(), emptyProject(), true);
  keepPaletteChoice();
}
