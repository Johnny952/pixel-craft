import { Image as ImageIcon } from "lucide-react";
import type { Project } from "@/lib/crochet/types";
import { ExportButton } from "./ExportButton";

const create = async (project: Project) => (await import("./pattern-png")).patternPng(project);

export function ExportPngButton({ project }: { project: Project }) {
  return <ExportButton project={project} kind="PNG" icon={ImageIcon} create={create} />;
}
