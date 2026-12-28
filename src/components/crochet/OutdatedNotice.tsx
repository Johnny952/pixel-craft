import { Button } from "@/components/ui/button";
import { outdatedPattern } from "@/lib/crochet/compilation-result";
import type { Project } from "@/lib/crochet/types";

/** Warns that the pattern on screen was compiled with other settings. */
export function OutdatedNotice({ project, onCompile }: { project: Project; onCompile?: () => void }) {
  const changed = outdatedPattern(project);
  if (!changed) return null;
  return (
    <div className="work-alert" role="alert">
      <p>
        <strong>El patrón no corresponde a tus ajustes.</strong> Cambiaste {changed} después de compilar. Vuelve a compilar o recupera el ajuste anterior en Diseñar.
      </p>
      {onCompile && (
        <div>
          <Button variant="outline" size="sm" onClick={onCompile}>Ir a Compilar</Button>
        </div>
      )}
    </div>
  );
}
