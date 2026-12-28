import { useBlocker } from "@tanstack/react-router";
import { useRef } from "react";
import { toast } from "sonner";

export function useWorkGuard(work: { name: string; flush(): Promise<boolean> }) {
  const switching = useRef(false);
  const question = `No se pudo guardar «${work.name}». Si sigues, perderás sus últimos cambios. ¿Continuar?`;
  const safe = async () => (await work.flush()) || window.confirm(question);
  // Solo salir de la ruta pregunta: los pasos y las hojas no cambian de trabajo.
  useBlocker({
    shouldBlockFn: async ({ current, next }) =>
      next.pathname !== current.pathname && !(await safe()),
    enableBeforeUnload: false,
  });
  /** Antes de cambiar de trabajo guarda el abierto; si no se puede, pregunta. */
  async function leave(next: () => Promise<void>, failure: string) {
    if (switching.current) return;
    switching.current = true;
    try {
      if (await safe()) await next();
    } catch {
      toast.error(failure);
    } finally {
      switching.current = false;
    }
  }
  return { leave };
}
