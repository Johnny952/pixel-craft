import { fabricSchema } from "./fabric/schema";
import type { Fabric } from "./fabric/types";
import { projectSchema } from "./project-schema";
import { adoptPattern } from "./recalculation";
import type { Project } from "./types";

export type Imported = { kind: "project"; project: Project } | { kind: "fabric"; fabric: Fabric };

/** Reads an exported file of either kind, so each section can offer to open the other one's. Stores nothing. */
export async function readImport(file: File): Promise<Imported> {
  if (file.size > 75 * 1024 * 1024) throw new Error("El archivo supera 75 MB");
  const raw: unknown = JSON.parse(await file.text());
  return (raw as { kind?: unknown } | null)?.kind === "tejido"
    ? { kind: "fabric", fabric: fabricSchema.parse(raw) }
    : { kind: "project", project: adoptPattern(projectSchema.parse(raw)) };
}
