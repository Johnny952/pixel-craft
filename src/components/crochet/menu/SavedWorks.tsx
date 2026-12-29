import { useNavigate } from "@tanstack/react-router";
import { Download, FolderOpen, Trash2, Upload } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { deleteFabric, exportFabric, openFabric } from "@/lib/crochet/fabric/storage";
import { readImport, type Imported } from "@/lib/crochet/import-file";
import { deleteProject, exportProject, openProject } from "@/lib/crochet/storage";
import type { Work } from "@/lib/crochet/works";
import { Sheet } from "../shell/Sheet";
import { useSheet } from "../shell/useSheet";
import { storeImport } from "./open-work";
import { Thumb } from "./Thumb";

const TYPE = { image: "Desde una imagen", fabric: "Punto por punto" };

export function SavedWorks({
  works,
  onOpen,
  onChanged,
}: {
  works: Work[];
  onOpen(work: Work): void;
  onChanged(): void;
}) {
  const sheet = useSheet("saved");
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  const importFile = async (file: File) => {
    if (busy.current) return;
    busy.current = true;
    try {
      let found: Imported;
      try {
        found = await readImport(file);
      } catch {
        toast.error("El archivo no es un trabajo válido.");
        return;
      }
      const link = await storeImport(found);
      // Se navega con la hoja ya cerrada, para que «atrás» no la reabra.
      sheet.close(() => void navigate(link));
    } catch {
      toast.error("No se pudo guardar lo importado. Inténtalo de nuevo.");
    } finally {
      busy.current = false;
    }
  };

  const exportWork = async (work: Work) => {
    try {
      if (work.mode === "image") {
        const { project } = await openProject(work.id);
        if (project) return exportProject(project);
      } else {
        const fabric = await openFabric(work.id);
        if (fabric) return exportFabric(fabric);
      }
    } catch {
      // Se avisa abajo.
    }
    toast.error(`No se pudo exportar «${work.name}».`);
    onChanged();
  };

  const remove = async (work: Work) => {
    const question = `¿Eliminar «${work.name}»? Se borrará de este navegador y no se podrá recuperar. Si quieres conservar una copia, expórtalo antes.`;
    if (!window.confirm(question)) return;
    try {
      await (work.mode === "image" ? deleteProject(work.id) : deleteFabric(work.id));
    } catch {
      toast.error(`No se pudo eliminar «${work.name}». Inténtalo de nuevo.`);
    }
    onChanged();
  };

  return (
    <>
      <button type="button" className="menu-op" onClick={sheet.show}>
        <FolderOpen aria-hidden />
        <span>
          <b>Mis guardados</b>
          <small>Abrir o importar un tejido.</small>
        </span>
      </button>
      <Sheet title="Mis guardados" open={sheet.open} onClose={() => sheet.close()}>
        <button type="button" className="saved-import" onClick={() => input.current?.click()}>
          <Upload size={18} aria-hidden /> Importar
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          aria-label="Importar archivo"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void importFile(file);
          }}
        />
        {works.length === 0 ? (
          <p className="saved-empty">Todavía no has guardado ningún tejido.</p>
        ) : (
          <ul className="saved-list">
            {works.map((work) => (
              <li key={`${work.mode}-${work.id}`} className="saved-work">
                <Thumb src={work.thumb} />
                <div className="saved-text">
                  <b>{work.name}</b>
                  <small>{TYPE[work.mode]}</small>
                  {work.percent !== undefined && <small>{work.percent} %</small>}
                </div>
                <div className="saved-actions">
                  <button
                    type="button"
                    className="saved-open"
                    aria-label={`Abrir ${work.name}`}
                    onClick={() => sheet.close(() => onOpen(work))}
                  >
                    Abrir
                  </button>
                  <button
                    type="button"
                    aria-label={`Exportar ${work.name}`}
                    onClick={() => void exportWork(work)}
                  >
                    <Download size={18} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={`Eliminar ${work.name}`}
                    onClick={() => void remove(work)}
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </>
  );
}
