import type { ReactNode } from "react";
import { ArrowLeft, Ellipsis, Redo2, TriangleAlert, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SaveStatus } from "@/hooks/use-project";
import { usePhone } from "@/hooks/use-phone";
import { StepBar, type StepItem } from "./StepBar";

// Lo guardado y lo que se está guardando no ocupan sitio en la barra.
const warnings: Partial<Record<SaveStatus, string>> = {
  error: "No se pudo guardar",
  blocked: "Sin guardar",
};

export function WorkShell<S extends string>({
  name,
  status,
  onBack,
  steps,
  step,
  onStep,
  stepsLabel,
  undo,
  redo,
  onMore,
  progress,
  canvas,
  controls,
  aside,
  children,
}: {
  name: string;
  status: SaveStatus;
  onBack(): void;
  steps?: StepItem<S>[] | undefined;
  step?: S;
  onStep?(step: S): void;
  /** Nombre accesible de la fila de pasos. */
  stepsLabel?: string;
  undo?: { run(): void; can: boolean };
  /** Solo se muestra en el escritorio. */
  redo?: { run(): void; can: boolean };
  onMore?(): void;
  progress?: number;
  canvas: ReactNode;
  controls: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const phone = usePhone();
  const warning = warnings[status];
  const side = !phone && Boolean(aside);
  return (
    <div className={side ? "work-shell has-aside" : "work-shell"}>
      <header className="work-bar flex h-[52px] items-center gap-1 border-b border-border bg-card px-1">
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Volver al menú"
          title="Volver al menú"
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>
        <span className="min-w-0 flex-1 truncate text-base font-semibold">{name}</span>
        {warning && (
          <span role="img" aria-label={warning} title={warning} className="shrink-0 px-1">
            <TriangleAlert className="size-5 text-destructive" />
          </span>
        )}
        {progress !== undefined && (
          <span className="shrink-0 px-1 text-sm tabular-nums">{progress}%</span>
        )}
        {undo && (
          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Deshacer"
            title="Deshacer"
            disabled={!undo.can}
            onClick={undo.run}
          >
            <Undo2 />
          </Button>
        )}
        {redo && !phone && (
          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Rehacer"
            title="Rehacer"
            disabled={!redo.can}
            onClick={redo.run}
          >
            <Redo2 />
          </Button>
        )}
        {onMore && (
          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Más"
            title="Más"
            onClick={onMore}
          >
            <Ellipsis />
          </Button>
        )}
      </header>
      {steps && (
        <StepBar<S>
          steps={steps}
          {...(step !== undefined && { step })}
          {...(onStep && { onStep })}
          {...(stepsLabel !== undefined && { label: stepsLabel })}
        />
      )}
      <div className="work-canvas">{canvas}</div>
      {controls && <div className="work-controls">{controls}</div>}
      {side && <aside className="work-aside">{aside}</aside>}
      {children}
    </div>
  );
}
