import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import {
  Check,
  CircleHelp,
  Download,
  Flower2,
  FolderOpen,
  Library,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { Designer } from "@/components/crochet/fabric/Designer";
import { FabricsDialog } from "@/components/crochet/fabric/FabricsDialog";
import { NewFabric } from "@/components/crochet/fabric/NewFabric";
import { KnittingScreen } from "@/components/crochet/knitting/KnittingScreen";
import { storeImport } from "@/components/crochet/menu/open-work";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFabric } from "@/hooks/use-fabric";
import { ScrollBox } from "@/components/crochet/shell/ScrollBox";
import { WorkShell } from "@/components/crochet/shell/WorkShell";
import { useTheme } from "@/components/crochet/shell/useTheme";
import { useWorkGuard } from "@/components/crochet/shell/useWorkGuard";
import type { SaveStatus } from "@/hooks/use-project";
import {
  downloadUnreadableFabrics,
  exportFabric,
  rememberStep,
} from "@/lib/crochet/fabric/storage";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { readImport } from "@/lib/crochet/import-file";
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

const saveLabels: Record<SaveStatus, string> = {
  idle: "Local",
  saving: "Guardando…",
  saved: "Guardado",
  error: "No se pudo guardar",
  blocked: "Sin guardar",
};

const STAGES = [
  { name: "Diseñar", hint: "Vueltas y puntos" },
  { name: "Tejer", hint: "Paso a paso" },
] as const;

function FabricStudio() {
  const studio = useFabric();
  const { id, fabric, loaded, saved, unreadable, design, flush } = studio;
  const { paso, nuevo: starting = false } = Route.useSearch();
  const stage = paso === "tejer" ? 1 : 0;
  const navigate = useNavigate({ from: "/tejidos" });
  const [listing, setListing] = useState(false);
  const [help, setHelp] = useState(false);
  const { dark, toggle: toggleTheme } = useTheme();
  const file = useRef<HTMLInputElement>(null);
  const switching = useRef(false);
  const current = loaded && !starting ? fabric : null;

  const show = (step: FabricStep) => void navigate({ search: { paso: step }, replace: true });
  const go = (etapa: 0 | 1) => show(etapa === 1 ? "tejer" : "vueltas");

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
    go(0);
  }

  async function openFabric(target: string) {
    if (!(await studio.open(target))) return false;
    go(0);
    return true;
  }

  async function importFile(chosen: File) {
    let imported: Awaited<ReturnType<typeof readImport>>;
    try {
      imported = await readImport(chosen);
    } catch {
      toast.error("El archivo no es un tejido válido.");
      return;
    }
    if (imported.kind === "project") {
      await openOtherMode(imported);
      return;
    }
    const { fabric: next } = imported;
    await leave(() => create(next), "No se pudo guardar el tejido importado. Sigues en el anterior.");
  }

  // Un patrón se abre en su modo, una vez guardado lo que hay aquí.
  async function openOtherMode(found: Awaited<ReturnType<typeof readImport>>) {
    if (switching.current) return;
    switching.current = true;
    try {
      if (fabric && !(await flush())) {
        toast.error(`No se pudo guardar «${fabric.name}». El patrón no se abrió.`);
        return;
      }
      await navigate(await storeImport(found));
    } catch {
      toast.error("No se pudo guardar el patrón. Inténtalo de nuevo.");
    } finally {
      switching.current = false;
    }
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

  if (current && stage === 1)
    return (
      <KnittingScreen
        key={`${id}-${dark ? "dark" : "light"}`}
        source={{ kind: "fabric", fabric: current, track: studio.track }}
        name={current.name}
        status={saved}
        onBack={toMenu}
        onDesign={() => go(0)}
        notice={alerts}
      />
    );

  return (
    <WorkShell
      name={current?.name ?? "Punto a Punto"}
      status={saved}
      onBack={toMenu}
      steps={current ? STAGES.map(({ name }, i) => ({ id: String(i), label: name })) : undefined}
      step={String(stage)}
      onStep={(id) => go(id === "1" ? 1 : 0)}
      stepsLabel="Etapas del tejido"
      controls={null}
      canvas={
        <ScrollBox view={`${id}:${current ? stage : "new"}`}>
          <div className="app-header">
            <Link to="/" className="brand">
              <span className="brand-symbol">
                <Flower2 strokeWidth={1.4} />
              </span>
              <span>
                Punto a Punto
                <small>TU TALLER DE CROCHET</small>
              </span>
            </Link>
            <div className="header-actions">
              <Button asChild variant="ghost" size="sm">
                <Link to="/imagen">Patrones</Link>
              </Button>
              <span className="local-tag">
                <ShieldCheck />
                Solo en tu dispositivo
              </span>
              <Button
                variant="ghost"
                size="icon"
                title={dark ? "Modo claro" : "Modo oscuro"}
                aria-label={dark ? "Modo claro" : "Modo oscuro"}
                onClick={toggleTheme}
              >
                {dark ? <Sun /> : <Moon />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                title="Ayuda"
                aria-label="Ayuda"
                onClick={() => setHelp(true)}
              >
                <CircleHelp />
              </Button>
            </div>
          </div>

          <div className="project-bar">
            <div className="project-title">
              <span className="label-xs">MI TEJIDO</span>
              {current && (
                <>
                  <input
                    aria-label="Nombre del tejido"
                    maxLength={MAX_NAME}
                    value={current.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      design((f) => ({ ...f, name }));
                    }}
                  />
                  <span className="save-status">
                    {saved === "saved" ? <Check /> : <span className="save-dot" />}
                    {saveLabels[saved]}
                  </span>
                </>
              )}
            </div>
            <div className="project-actions">
              <Button
                variant="ghost"
                size="sm"
                disabled={!current}
                onClick={() =>
                  void leave(
                    () => navigate({ search: { paso: "inicio", nuevo: true }, replace: true }),
                    "No se pudo empezar otro tejido.",
                  )
                }
              >
                <Plus />
                Nuevo
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!loaded}
                onClick={() => setListing(true)}
              >
                <Library />
                Mis tejidos
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!loaded}
                onClick={() => file.current?.click()}
              >
                <FolderOpen />
                Importar
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!current}
                onClick={() => current && exportFabric(current)}
              >
                <Download />
                Exportar
              </Button>
              <input
                ref={file}
                type="file"
                hidden
                accept=".json,application/json"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  if (chosen) void importFile(chosen);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {alerts}
          {current && <p className="step-hint">{STAGES[stage]!.hint}</p>}

          <main className="studio-main" key={id}>
            {!loaded ? (
              <div className="loading-project">Abriendo tu taller…</div>
            ) : !current ? (
              <>
                {fabric && (
                  <Button variant="ghost" size="sm" onClick={() => go(0)}>
                    Volver al diseño
                  </Button>
                )}
                <NewFabric
                  onCreate={(f) =>
                    leave(() => create(f), "No se pudo guardar el tejido nuevo. Inténtalo de nuevo.")
                  }
                />
              </>
            ) : (
              <Designer
                fabric={current}
                design={design}
                undo={studio.undo}
                redo={studio.redo}
                canUndo={studio.canUndo}
                canRedo={studio.canRedo}
              />
            )}
          </main>

          <footer className="app-footer">
            <span>
              <ShieldCheck />
              Tus tejidos y tu progreso se quedan contigo.
            </span>
            <span>
              Hecho para crear, punto a punto.
              <Flower2 />
            </span>
          </footer>
        </ScrollBox>
      }
    >
      <FabricsDialog
        open={listing}
        onOpenChange={setListing}
        currentId={fabric ? id : ""}
        flush={flush}
        onOpenFabric={openFabric}
      />
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent>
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
