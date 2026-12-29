import { defaultProject } from "@/lib/crochet/defaults";
import type { Project } from "@/lib/crochet/types";

/** The example as saved before patterns noted their inputs: no `madeWith`. */
export function oldProject(): Project {
  const project = defaultProject();
  const { madeWith: _, ...pattern } = project.pattern!;
  return { ...project, pattern };
}
