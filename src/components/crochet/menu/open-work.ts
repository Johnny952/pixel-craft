import { emptyProject, uid } from "@/lib/crochet/defaults";
import { fabricStarted, openFabric, saveFabric } from "@/lib/crochet/fabric/storage";
import type { Imported } from "@/lib/crochet/import-file";
import { workLink } from "@/lib/crochet/routes";
import {
  isUntouched,
  listProjects,
  loadProject,
  openProject,
  projectStarted,
  saveProject,
} from "@/lib/crochet/storage";
import type { Project } from "@/lib/crochet/types";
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

/** Where an imported image project opens, whether it came in from the menu or from «/imagen». */
export const importedProjectLink = (project: Project): WorkLink =>
  workLink({
    id: "",
    name: "",
    updated: 0,
    mode: "image",
    started: projectStarted(project),
    step: "foto",
  });

/** Saves an imported file as another work of its own mode, and says where to show it. */
export async function storeImport(found: Imported): Promise<WorkLink> {
  const work = { id: uid(), name: "", updated: Date.now() };
  if (found.kind === "project") {
    await saveProject(work.id, found.project, true);
    keepPaletteChoice();
    return importedProjectLink(found.project);
  }
  await saveFabric(work.id, found.fabric, true);
  return workLink({
    ...work,
    mode: "fabric",
    started: fabricStarted(found.fabric),
    step: "vueltas",
  });
}

/** A new project for a photo: one that nothing was done to, the open one first, else another one. */
export async function startFromImage(): Promise<void> {
  const { project } = await loadProject();
  if (project && isUntouched(project)) return;
  const spare = (await listProjects()).find((item) => item.untouched);
  const reused = spare && (await openProject(spare.id)).project;
  if (!reused || !isUntouched(reused)) await saveProject(uid(), emptyProject(), true);
  keepPaletteChoice();
}
