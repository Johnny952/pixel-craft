import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type HelpPart = { label: string; body: ReactNode };

/** La ayuda va por partes: cada una cabe en la pantalla más baja sin desplazar nada. */
export function HelpDialog({
  open,
  onOpenChange,
  title,
  description,
  parts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  parts: HelpPart[];
}) {
  const [at, setAt] = useState(0);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="help-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="help-parts" role="group" aria-label="Partes de la ayuda">
          {parts.map((part, i) => (
            <Button
              key={part.label}
              variant={i === at ? "default" : "outline"}
              aria-pressed={i === at}
              onClick={() => setAt(i)}
            >
              {part.label}
            </Button>
          ))}
        </div>
        <div className="help-content">{parts[at]?.body}</div>
      </DialogContent>
    </Dialog>
  );
}
