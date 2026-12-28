import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { exportFileName } from "@/lib/crochet/chart";
import { downloadBlob } from "@/lib/crochet/storage";
import type { Project } from "@/lib/crochet/types";

interface Props { project: Project; kind: "PDF" | "PNG"; icon: LucideIcon; create: (project: Project) => Promise<Blob> }

/** Downloads the pattern as a file, made in the browser. */
export function ExportButton({ project, kind, icon: Icon, create }: Props) {
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      // Large patterns block the page for a moment: let the busy label paint first.
      await new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve)));
      downloadBlob(await create(project), exportFileName(project.name, kind.toLowerCase()));
    } catch (error) {
      console.error(error);
      toast.error(`No se pudo crear el ${kind}. Inténtalo de nuevo.`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="outline" size="sm" disabled={busy || !project.pattern} onClick={() => void save()}>
      <Icon /><span>{busy ? `Creando ${kind}…` : `Patrón en ${kind}`}</span>
    </Button>
  );
}
