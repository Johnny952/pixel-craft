import { Info } from "lucide-react";
import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { STITCH_IDS, STITCHES } from "@/lib/crochet/fabric/catalogue";
import type { StitchId } from "@/lib/crochet/fabric/types";
import { LessonCard } from "./LessonCard";

/** Los puntos del catálogo; con `anchoredOnly`, los que se tejen en la vuelta anterior. */
export function StitchPicker({
  value,
  onPick,
  anchoredOnly = false,
}: {
  value?: StitchId | undefined;
  onPick: (s: StitchId) => void;
  anchoredOnly?: boolean;
}) {
  const ids = anchoredOnly ? STITCH_IDS.filter((id) => STITCHES[id].anchored) : STITCH_IDS;
  const [learning, setLearning] = useState<StitchId>();
  // Sin DialogTrigger, el foco hay que devolverlo a mano.
  const opener = useRef<HTMLButtonElement | null>(null);
  return (
    <div role="group" aria-label="Puntos" className="stitch-picker">
      {ids.map((id) => (
        <span key={id} className="stitch-choice">
          <button
            type="button"
            aria-pressed={id === value}
            title={STITCHES[id].synonyms.join(", ") || undefined}
            onClick={() => onPick(id)}
          >
            {STITCHES[id].name}
          </button>
          <button
            type="button"
            aria-label={`Ficha de ${STITCHES[id].name}`}
            aria-haspopup="dialog"
            title="Cómo se teje"
            onClick={(event) => {
              opener.current = event.currentTarget;
              setLearning(id);
            }}
          >
            <Info aria-hidden="true" />
          </button>
        </span>
      ))}
      <Dialog
        open={learning !== undefined}
        onOpenChange={(open) => !open && setLearning(undefined)}
      >
        {learning !== undefined && (
          <DialogContent
            aria-describedby={undefined}
            className="lesson-dialog"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus();
            }}
          >
            <DialogTitle className="sr-only">Cómo se teje: {STITCHES[learning].name}</DialogTitle>
            <LessonCard key={learning} stitch={learning} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
