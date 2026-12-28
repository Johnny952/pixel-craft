import { useState } from "react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/crochet/storage";
import type { Project } from "@/lib/crochet/types";

export function ExportPdfButton({ project }: { project: Project }) {
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const { patternPdf, pdfFileName } = await import("@/lib/crochet/pattern-pdf");
      // Large patterns block the page for a moment: let the busy label paint first.
      await new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve)));
      downloadBlob(await patternPdf(project), pdfFileName(project.name));
    } catch (error) {
      console.error(error);
      toast.error("No se pudo crear el PDF. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="outline" size="sm" disabled={busy || !project.pattern} onClick={() => void save()}>
      <FileText /><span>{busy ? "Creando PDF…" : "Patrón en PDF"}</span>
    </Button>
  );
}
