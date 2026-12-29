import { useNavigate } from "@tanstack/react-router";
import { Image as ImageIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { defaultProject, uid } from "@/lib/crochet/defaults";
import { downloadUnreadableFabrics, loadFabric } from "@/lib/crochet/fabric/storage";
import { demoLayer } from "@/lib/crochet/demo";
import { downloadUnreadable, loadProject, saveProject } from "@/lib/crochet/storage";
import { continueWork, listWorks, type Work } from "@/lib/crochet/works";
import { useTheme } from "../shell/useTheme";
import { keepPaletteChoice } from "@/hooks/use-project";
import { openWork, startFromImage } from "./open-work";
import { useOfflineReady } from "@/lib/offline/ready";
import { SavedWorks } from "./SavedWorks";
import { Thumb } from "./Thumb";

type Saved = {
  works: Work[];
  blocked: boolean;
  unlisted: boolean;
  projects: unknown[];
  fabrics: boolean;
};

async function read(): Promise<Saved> {
  // Antes de listar: solo cargar adopta lo que guardaron las primeras versiones.
  const [projects, fabrics] = await Promise.all([
    loadProject().then(
      (s) => s.unreadable,
      () => [],
    ),
    loadFabric().then(
      (s) => s.unreadable,
      () => false,
    ),
  ]);
  const { works, unreadable, blocked } = await listWorks();
  return { works, blocked, unlisted: unreadable.length > 0, projects, fabrics };
}

/** Punto por punto: an example of the rounds it is made of. */
function RoundsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v6M12 15v6M3 12h6M15 12h6" />
    </svg>
  );
}

export function MainMenu() {
  useTheme();
  const navigate = useNavigate();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [noExample, setNoExample] = useState(false);
  const offline = useOfflineReady();
  const busy = useRef(false);
  const refresh = useCallback(() => void read().then(setSaved), []);
  useEffect(refresh, [refresh]);

  /** One start at a time: a second tap must not create a second work. */
  const once = async (action: () => Promise<void>, failure: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await action();
    } catch {
      toast.error(failure);
    } finally {
      busy.current = false;
    }
  };

  const open = (work: Work) =>
    void once(async () => {
      const link = await openWork(work);
      if (link) return navigate(link);
      toast.error(`No se pudo abrir «${work.name}».`);
      refresh();
    }, `No se pudo abrir «${work.name}».`);

  const fromImage = () =>
    void once(async () => {
      // Sin almacenamiento no hay nada que crear; el modo imagen lo avisa.
      if (!saved?.blocked) await startFromImage();
      await navigate({ to: "/imagen", search: { paso: "foto" } });
    }, "No se pudo crear el proyecto. Inténtalo de nuevo.");

  const example = () =>
    void once(async () => {
      // La foto del ejemplo llega guardada: sin almacenamiento se abriría vacía.
      if (saved?.blocked) return setNoExample(true);
      await saveProject(uid(), defaultProject(), true);
      keepPaletteChoice();
      await navigate({ to: "/imagen", search: { paso: "foto" } });
    }, "No se pudo guardar el ejemplo. Inténtalo de nuevo.");

  if (!saved) return <p className="menu-loading">Abriendo tu taller…</p>;
  const last = continueWork(saved.works);

  return (
    <main className="menu">
      <h1>Punto a Punto</h1>
      {offline && (
        <p className="menu-offline" role="status">
          Lista para usar sin conexión en este dispositivo
        </p>
      )}
      {(saved.blocked || saved.unlisted || saved.projects.length > 0 || saved.fabrics) && (
        <div className="menu-alerts">
          {saved.blocked && (
            <div className="menu-alert" role="alert">
              {/* La negativa del ejemplo ocupa este mismo aviso: con dos no cabe en 360×560. */}
              <strong>
                {noExample
                  ? "Tu navegador no deja guardar, así que el ejemplo no se puede abrir."
                  : "Tus cambios no se están guardando."}
              </strong>
              <span>
                {!noExample && "No pudimos abrir el almacenamiento de este navegador. "}
                Recarga la página para volver a intentarlo.
              </span>
            </div>
          )}
          {saved.unlisted && (
            <div className="menu-alert" role="alert">
              <strong>No pudimos leer parte de lo guardado.</strong>
              <span>Recarga la página para volver a intentarlo.</span>
            </div>
          )}
          {saved.projects.length > 0 && (
            <div className="menu-alert" role="alert">
              <strong>Un proyecto guardado no se pudo leer.</strong>
              <button type="button" onClick={() => downloadUnreadable(saved.projects)}>
                Descargar copia
              </button>
            </div>
          )}
          {saved.fabrics && (
            <div className="menu-alert" role="alert">
              <strong>Un tejido guardado no se pudo leer.</strong>
              <button
                type="button"
                onClick={() =>
                  void downloadUnreadableFabrics().catch(() =>
                    toast.error("No se pudo descargar la copia."),
                  )
                }
              >
                Descargar copia
              </button>
            </div>
          )}
        </div>
      )}
      {last ? (
        <button type="button" className="menu-go" onClick={() => open(last)}>
          <span className="menu-cover">
            <Thumb src={last.thumb} />
          </span>
          <span className="menu-go-text">
            <span>
              <b>Seguir tejiendo</b>
              <small>
                {last.name}
                {last.percent !== undefined && `, ${last.percent} %`}
              </small>
            </span>
            <span aria-hidden>→</span>
          </span>
        </button>
      ) : (
        <button type="button" className="menu-go" onClick={example}>
          <span className="menu-cover">
            <img className="thumb" src={demoLayer().src} alt="" />
          </span>
          <span className="menu-go-text">
            <span>
              <b>Probar con el ejemplo</b>
              <small>{defaultProject().name}</small>
            </span>
            <span aria-hidden>→</span>
          </span>
        </button>
      )}
      <button type="button" className="menu-op" onClick={fromImage}>
        <ImageIcon aria-hidden />
        <span>
          <b>Desde una imagen</b>
          <small>Convierte una foto en patrón.</small>
        </span>
      </button>
      <button
        type="button"
        className="menu-op"
        onClick={() => void navigate({ to: "/tejidos", search: { paso: "inicio", nuevo: true } })}
      >
        <RoundsIcon />
        <span>
          <b>Punto por punto</b>
          <small>Arma tu tejido vuelta a vuelta.</small>
        </span>
      </button>
      <SavedWorks works={saved.works} onOpen={open} onChanged={refresh} />
    </main>
  );
}
