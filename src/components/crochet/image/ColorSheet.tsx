import { useRef, useState } from "react";
import { Merge, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { changeYarn, editPalette, removeFromPalette } from "@/lib/crochet/palette";
import { MAX_NAME } from "@/lib/crochet/project-schema";
import type { Project } from "@/lib/crochet/types";
import { HexField } from "../PalettePanel";
import { Sheet } from "../shell/Sheet";
import { Field } from "../ui";

/** One yarn: name, color, and what removes it. Nothing here recalculates the pattern. */
export function ColorSheet({
  project,
  index,
  update,
  record,
  onClose,
}: {
  project: Project;
  index: number;
  update: (fn: (p: Project) => Project) => void;
  /** Like `update`, leaving a step to undo. */
  record: (fn: (p: Project) => Project) => void;
  onClose(): void;
}) {
  // By id, not index: indices shift every time a color is removed.
  const [destination, setDestination] = useState("");
  const yarn = project.palette[index]!;
  const others = project.palette.filter((c) => c.id !== yarn.id);
  const into = others.find((c) => c.id === destination) ?? others[0];
  // Typing a name or dragging through colors is one change to undo, not one per keystroke.
  const recorded = useRef("");
  const change = (patch: Partial<Project["palette"][number]>) => {
    const field = Object.keys(patch).join();
    const apply = recorded.current === field ? update : record;
    recorded.current = field;
    apply((p) => changeYarn(p, index, patch));
  };
  const remove = (target?: number) => {
    record((p) => editPalette(p, (q) => removeFromPalette(q, index, target)));
    onClose();
  };
  return (
    <Sheet title={yarn.name || "Color"} open onClose={onClose}>
      <div className="color-sheet">
        <Field label="Nombre del color">
          <input
            className="field"
            maxLength={MAX_NAME}
            value={yarn.name}
            onChange={(e) => change({ name: e.target.value })}
          />
        </Field>
        <div className="color-sheet-row">
          <HexField value={yarn.hex} label="HEX" onChange={(hex) => change({ hex })} />
          <input
            type="color"
            aria-label="Elegir color"
            value={yarn.hex}
            onChange={(e) => change({ hex: e.target.value })}
          />
        </div>
        {into && (
          <>
            <Field label="Color de destino">
              <select
                className="field"
                value={into.id}
                onChange={(e) => setDestination(e.target.value)}
              >
                {others.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Button
              variant="secondary"
              onClick={() => remove(project.palette.findIndex((c) => c.id === into.id))}
            >
              <Merge />
              Fusionar colores
            </Button>
          </>
        )}
        <Button variant="outline" disabled={project.palette.length < 2} onClick={() => remove()}>
          <Trash2 />
          Borrar color
        </Button>
      </div>
    </Sheet>
  );
}
