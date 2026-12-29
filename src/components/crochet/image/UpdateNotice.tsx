import { Button } from "@/components/ui/button";
import { changedText } from "@/lib/crochet/recalculation";
import type { AutoCompile } from "./useAutoCompile";

/**
 * What the calculation has to say. "Calculando…" floats over the drawing, so its
 * container must be positioned; the rest takes its own place.
 */
export function UpdateNotice({ compile }: { compile: AutoCompile }) {
  const { state, changed, loss, run } = compile;
  if (state === "idle") return null;
  if (state === "working")
    return (
      <p
        role="status"
        className="pointer-events-none absolute left-1/2 top-2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-border bg-card px-3 py-1 text-sm text-foreground"
      >
        Calculando…
      </p>
    );
  const update = () => {
    if (!loss || window.confirm(`${loss}\n\n¿Actualizar de todos modos?`)) run();
  };
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive bg-card px-3 py-2 text-sm text-foreground"
    >
      <p>
        {state === "error"
          ? "No se pudo calcular el patrón. Se conservó lo que tenías."
          : changedText(changed)}
      </p>
      <Button variant="outline" className="min-h-11 min-w-11" onClick={update}>
        {state === "error" ? "Reintentar" : "Actualizar"}
      </Button>
    </div>
  );
}
