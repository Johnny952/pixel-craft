import { FileText } from "lucide-react";
import type { Project } from "@/lib/crochet/types";
import { ExportButton } from "./ExportButton";

const create = async (project: Project) => (await import("@/lib/crochet/pattern-pdf")).patternPdf(project);

export function ExportPdfButton({ project }: { project: Project }) {
  return <ExportButton project={project} kind="PDF" icon={FileText} create={create} />;
}
