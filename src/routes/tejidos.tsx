import { useEffect, useMemo, useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { CircleHelp, Download, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { MeasureStep } from "@/components/crochet/fabric/MeasureStep";
import { RoundsStep } from "@/components/crochet/fabric/RoundsStep";
import { StartStep } from "@/components/crochet/fabric/StartStep";
import { useRoundEditor } from "@/components/crochet/fabric/useRoundEditor";
import { useUndoKeys } from "@/components/crochet/fabric/useUndoKeys";
import { KnittingScreen } from "@/components/crochet/knitting/KnittingScreen";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFabric } from "@/hooks/use-fabric";
import { Sheet } from "@/components/crochet/shell/Sheet";
import { WorkShell } from "@/components/crochet/shell/WorkShell";
import { useSheet } from "@/components/crochet/shell/useSheet";
import { useTheme } from "@/components/crochet/shell/useTheme";
import { useWorkGuard } from "@/components/crochet/shell/useWorkGuard";
import { expand } from "@/lib/crochet/fabric/expand";
import {
  downloadUnreadableFabrics,
  exportFabric,
  rememberStep,
} from "@/lib/crochet/fabric/storage";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { MAX_NAME } from "@/lib/crochet/project-schema";
import { fabricStep, oldFabricLink, type FabricStep } from "@/lib/crochet/routes";

type Search = { paso?: FabricStep; nuevo?: true };

const TITLE = "Diseña tu tejido — Punto a Punto";
const DESCRIPTION =
  "Diseña un tejido de crochet por vueltas o filas, míralo dibujado y descubre si quedará plano.";

export const Route = createFileRoute("/tejidos")({
  validateSearch: ({ paso, nuevo }: Record<string, unknown>): Search => ({
    ...(paso !== undefined && { paso: fabricStep(paso) }),
    ...(nuevo === true && { nuevo }),
  }),
  // El router conserva en la dirección los valores que validateSearch descarta.
  beforeLoad: ({ location }) => {
    const { etapa, paso, nuevo } = location.search as Record<string, unknown>;
    const old = etapa !== undefined;
    const invalid =
      (paso !== undefined && paso !== fabricStep(paso)) || (nuevo !== undefined && nuevo !== true);
    if (!old && !invalid) return;
    const next = old ? oldFabricLink(etapa) : paso === undefined ? null : fabricStep(paso);
    throw redirect({
      to: "/tejidos",
      search: { ...(next && { paso: next }), ...(nuevo === true && { nuevo }) },
      replace: true,
    });
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FabricStudio,
});

const STEPS: { id: FabricStep; label: string }[] = [
  { id: "inicio", label: "Inicio" },
  { id: "vueltas", label: "Vueltas" },
  { id: "medida", label: "Color y medida" },
  { id: "tejer", label: "Tejer" },
];

const noKeys = () => {};

/** El editor de vueltas solo vive mientras su paso está a la vista. */
function Rounds({
  fabric,
  design,
  undo,
}: Pick<ReturnType<typeof useFabric>, "design" | "undo"> & { fabric: Fabric }) {
  const editor = useRoundEditor({ fabric, design, undo });
  return <RoundsStep editor={editor} fabric={fabric} />;
}

function Measure({
  fabric,
  design,
}: Pick<ReturnType<typeof useFabric>, "design"> & { fabric: Fabric }) {
  const expanded = useMemo(() => expand(fabric), [fabric]);
  return <MeasureStep fabric={fabric} expanded={expanded} design={design} />;
}

function FabricStudio() {
  const studio = useFabric();
  const { id, fabric, loaded, saved, unreadable, design, flush } = studio;
  const { paso, nuevo: starting = false } = Route.useSearch();
  const navigate = useNavigate({ from: "/tejidos" });
  const [creating, setCreating] = useState(false);
  const [help, setHelp] = useState(false);
  const sheet = useSheet("mas");
  const { dark, toggle: toggleTheme } = useTheme();
  const current = loaded && !starting ? fabric : null;

  // Sin un tejido abierto, o mientras se empieza otro, solo existe «Inicio».
  const step: FabricStep = current ? (paso ?? "vueltas") : "inicio";
  const show = (next: FabricStep) => void navigate({ search: { paso: next }, replace: true });

  // Detrás del formulario de uno nuevo no se deshace: cambiaría el anterior sin que se vea.
  const undoable = !!current && !creating && step !== "tejer";
  useUndoKeys(undoable ? studio.undo : noKeys, undoable ? studio.redo : noKeys);

  // Mientras se elige la base, el paso no es del tejido guardado.
  const hasFabric = !!fabric;
  useEffect(() => {
    if (loaded && hasFabric && paso && !starting) void rememberStep(id, paso).catch(() => {});
  }, [loaded, hasFabric, id, paso, starting]);

  // Los enlaces a los patrones y el botón de volver también guardan antes.
  const { leave } = useWorkGuard({
    name: fabric?.name ?? "",
    flush: async () => !fabric || (await flush()),
  });
  const toMenu = () =>
    void leave(
      () => navigate({ to: "/", ignoreBlocker: true }),
      "No se pudo volver al menú. Inténtalo de nuevo.",
    );

  async function create(f: Fabric) {
    if (!(await studio.create(f))) throw new Error("not saved");
    show("vueltas");
  }

  async function discard() {
    const question =
      "¿Descartar el tejido que no se pudo leer? Se borrará de este navegador y no se podrá recuperar.";
    if (!window.confirm(question)) return;
    try {
      await studio.discardUnreadable();
    } catch {
      toast.error("No se pudo descartar. Inténtalo de nuevo.");
    }
  }

  // Se ven en las dos pantallas: en el taller y al tejer.
  const alerts = (
    <>
      {unreadable && (
        <div className="work-alert" role="alert">
          <p>
            <strong>Un tejido guardado no se pudo leer.</strong> Lo apartamos para no
            sobrescribirlo. Descarga una copia antes de descartarlo.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void downloadUnreadableFabrics().catch(() =>
                toast.error("No se pudo descargar la copia. Inténtalo de nuevo."),
              )
            }
          >
            Descargar copia
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void discard()}>
            Descartar
          </Button>
        </div>
      )}
      {saved === "blocked" && (
        <div className="work-alert" role="alert">
          <p>
            <strong>Tus cambios no se están guardando.</strong> No pudimos abrir el almacenamiento
            de este navegador. Exporta el tejido antes de cerrar y recarga la página para volver a
            intentarlo.
          </p>
        </div>
      )}
    </>
  );

  if (current && step === "tejer")
    return (
      <KnittingScreen
        key={`${id}-${dark ? "dark" : "light"}`}
        source={{ kind: "fabric", fabric: current, track: studio.track }}
        name={current.name}
        status={saved}
        onBack={toMenu}
        onDesign={() => show("vueltas")}
        notice={alerts}
      />
    );

  return (
    <WorkShell
      name={fabric?.name ?? "Punto a Punto"}
      status={saved}
      onBack={toMenu}
      steps={STEPS.map((s) => ({
        ...s,
        ...(!current && s.id !== "inicio" && { disabled: "Primero crea tu tejido." }),
      }))}
      step={step}
      onStep={(next) => show(fabricStep(next))}
      stepsLabel="Etapas del tejido"
      {...(undoable && {
        undo: { run: studio.undo, can: studio.canUndo },
        redo: { run: studio.redo, can: studio.canRedo },
      })}
      {...(current && { onMore: sheet.show })}
      controls={null}
      canvas={
        <div className="knit-canvas">
          <div className="knit-alerts">{alerts}</div>
          <div className="knit-drawing" key={id}>
            {!loaded ? (
              <div className="loading-project">Abriendo tu taller…</div>
            ) : step === "vueltas" && current ? (
              <Rounds fabric={current} design={design} undo={studio.undo} />
            ) : step === "medida" && current ? (
              <Measure fabric={current} design={design} />
            ) : (
              <div className="start-step">
                {starting && fabric && (
                  <button type="button" className="start-back" onClick={() => show("vueltas")}>
                    Volver al diseño
                  </button>
                )}
                <StartStep
                  fabric={current}
                  onCreating={setCreating}
                  onCreate={(f) =>
                    leave(
                      () => create(f),
                      "No se pudo guardar el tejido nuevo. Inténtalo de nuevo.",
                    )
                  }
                />
              </div>
            )}
          </div>
        </div>
      }
    >
      {current && (
        <Sheet title="Más" open={sheet.open} onClose={() => sheet.close()}>
          <div className="knit-sheet">
            <label>
              Nombre del tejido
              <input
                className="field"
                maxLength={MAX_NAME}
                value={current.name}
                onChange={(e) => {
                  const name = e.target.value;
                  design((f) => ({ ...f, name }));
                }}
              />
            </label>
            <Button variant="outline" onClick={() => exportFabric(current)}>
              <Download />
              Exportar
            </Button>
            <Button variant="outline" onClick={toggleTheme}>
              {dark ? <Sun /> : <Moon />}
              {dark ? "Modo claro" : "Modo oscuro"}
            </Button>
            <Button variant="outline" onClick={() => sheet.close(() => setHelp(true))}>
              <CircleHelp />
              Ayuda
            </Button>
          </div>
        </Sheet>
      )}
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="help-dialog">
          <DialogHeader>
            <DialogTitle>Cómo diseñar un tejido</DialogTitle>
            <DialogDescription>De la primera vuelta al borde.</DialogDescription>
          </DialogHeader>
          <div className="help-content">
            <p>
              <b>Empieza con una base.</b> Elige círculo o rectángulo, el punto y el tamaño.
            </p>
            <p>
              <b>Cambia lo que quieras.</b> Toca un punto del dibujo o elige una vuelta en la lista.
              Puedes cambiar toda la vuelta, cada repetición o un solo punto.
            </p>
            <p>
              <b>Mira los avisos.</b> Si a una vuelta le sobra o le falta ancho, te decimos cuánto.
              Es una estimación: puedes seguir sin corregirla.
            </p>
            <p>
              <b>Ajusta tu punto.</b> Si tus puntos salen más altos o más bajos de lo habitual,
              cambia «Alto de tu punto».
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </WorkShell>
  );
}
