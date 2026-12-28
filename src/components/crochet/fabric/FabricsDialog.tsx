import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteFabric, listFabrics, type FabricSummary } from "@/lib/crochet/fabric/storage";

const day = (time: number) =>
  new Date(time).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });

export function FabricsDialog({
  open,
  onOpenChange,
  currentId,
  flush,
  onOpenFabric,
}: {
  open: boolean;
  onOpenChange(o: boolean): void;
  currentId: string;
  flush(): Promise<boolean>;
  onOpenFabric(id: string): Promise<boolean>;
}) {
  const [items, setItems] = useState<FabricSummary[] | "loading" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const save = useRef(flush);
  save.current = flush;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setItems("loading");
    // Guarda antes de listar, para que el tejido abierto salga con su nombre actual.
    save
      .current()
      .then(listFabrics)
      .then(
        (list) => !cancelled && setItems(list),
        () => !cancelled && setItems("error"),
      );
    return () => {
      cancelled = true;
    };
  }, [open]);

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    try {
      await action();
    } catch {
      toast.error(failure);
    }
    try {
      setItems(await listFabrics());
    } catch {
      setItems("error");
    }
    setBusy(false);
  }

  const openItem = ({ id, name }: FabricSummary) =>
    run(
      async () => {
        const lose =
          "No se pudo guardar el tejido abierto. Si sigues, perderás sus últimos cambios.";
        if (!(await flush()) && !window.confirm(`${lose} ¿Continuar?`)) return;
        if (!(await onOpenFabric(id))) throw new Error("unreadable");
        onOpenChange(false);
      },
      `No se pudo abrir «${name || "Sin nombre"}».`,
    );

  const remove = ({ id, name }: FabricSummary) => {
    const title = name || "Sin nombre";
    if (
      window.confirm(
        `¿Eliminar «${title}»? Se borrará de este navegador y no se podrá recuperar. Si quieres conservar una copia, ábrelo y expórtalo antes.`,
      )
    )
      void run(() => deleteFabric(id), `No se pudo eliminar «${title}».`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mis tejidos</DialogTitle>
          <DialogDescription>
            Están guardados en este navegador. Exporta los que quieras llevar a otro dispositivo.
          </DialogDescription>
        </DialogHeader>
        {items === "loading" ? (
          <p className="project-list-note">Buscando tus tejidos…</p>
        ) : items === "error" ? (
          <p className="project-list-note" role="alert">
            No se pudieron leer tus tejidos.
          </p>
        ) : items.length === 0 ? (
          <p className="project-list-note">Todavía no tienes tejidos guardados.</p>
        ) : (
          <ul className="project-list">
            {items.map((item) => {
              const name = item.name || "Sin nombre";
              const noun = item.shape === "circle" ? "vuelta" : "fila";
              return (
                <li key={item.id}>
                  <div>
                    <strong>{name}</strong>
                    <small>
                      {item.rounds} {noun}
                      {item.rounds === 1 ? "" : "s"} · {day(item.updated)}
                    </small>
                  </div>
                  {item.id === currentId ? (
                    <span className="project-current">Abierto</span>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        aria-label={`Abrir ${name}`}
                        onClick={() => void openItem(item)}
                      >
                        Abrir
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        title="Eliminar"
                        aria-label={`Eliminar ${name}`}
                        onClick={() => remove(item)}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
