import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const TEXTS = {
  fabric: { title: "Este archivo es un tejido.", accept: "Abrir en Tejidos" },
  project: { title: "Este archivo es un patrón de cuadrícula.", accept: "Abrir en Patrones" },
};

/** An imported file that belongs to the other section. `onAccept` resolves when its work is done, or has failed. */
export function WrongSection({
  kind,
  open,
  onAccept,
  onClose,
}: {
  kind: keyof typeof TEXTS;
  open: boolean;
  onAccept: () => Promise<void>;
  onClose: () => void;
}) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const { title, accept } = TEXTS[kind];
  async function run() {
    if (running.current) return; // a second click must not store it twice
    running.current = true;
    setBusy(true);
    try {
      await onAccept();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !running.current && onClose()}>
      <DialogContent aria-busy={busy}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Guardaremos lo que tienes abierto antes de cambiar.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy} onClick={() => void run()}>
            {accept}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
