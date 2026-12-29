import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Eraser, Hand, PaintBucket, Paintbrush, Pipette } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePhone } from "@/hooks/use-phone";
import { hexToRgb } from "@/lib/crochet/color";
import { floodFill } from "@/lib/crochet/reading";
import { cleanStrays } from "@/lib/crochet/stray";
import type { Project } from "@/lib/crochet/types";
import { useUndoKeys } from "../fabric/useUndoKeys";
import type { Touch } from "../PatternCanvas";
import { NativeSelect } from "../ui";
import { Drawing } from "./Drawing";
import type { Retouch } from "./useRetouch";

const TOOLS = [
  { id: "pan", label: "Mover", icon: Hand },
  { id: "brush", label: "Pincel", icon: Paintbrush },
  { id: "erase", label: "Borrador", icon: Eraser },
  { id: "fill", label: "Bote", icon: PaintBucket },
  { id: "pick", label: "Cuentagotas", icon: Pipette },
] as const;
type Tool = (typeof TOOLS)[number]["id"];
type StraySize = "1" | "2" | "3" | "4" | "6";
const STRAY_SIZES: { value: StraySize; label: string }[] = [
  { value: "1", label: "1 punto" },
  { value: "2", label: "Grupos de hasta 2" },
  { value: "3", label: "Grupos de hasta 3" },
  { value: "4", label: "Grupos de hasta 4" },
  { value: "6", label: "Grupos de hasta 6" },
];

/** Paso «Retoques». */
export function RetouchStep({
  project,
  retouch,
  yarn,
  children,
}: {
  project: Project;
  retouch: Retouch;
  /** The brush's thread, when something outside the step also picks it. */
  yarn?: [string | null, (id: string) => void] | undefined;
  children?: ReactNode;
}) {
  const phone = usePhone();
  const [tool, setTool] = useState<Tool>("pan");
  const own = useState<string | null>(null);
  const [selected, setSelected] = yarn ?? own;
  const [grid, setGrid] = useState(true);
  const [straySize, setStraySize] = useState<StraySize>("1");
  const { pattern, palette } = project;
  const found = palette.findIndex((c) => c.id === selected);
  const color = found < 0 ? 0 : found;
  const { stroke, begin, paint, commit, cancel, record, undo, redo } = retouch;
  useUndoKeys(undo, redo);
  // Leaving the step drops the stroke that was under way.
  useEffect(() => cancel, [cancel]);
  const shown = useMemo(() => {
    if (!project.pattern || !stroke?.size) return project;
    const cells = project.pattern.cells.slice();
    for (const [cell, k] of stroke) cells[cell] = k;
    return { ...project, pattern: { ...project.pattern, cells } };
  }, [project, stroke]);

  const value = tool === "erase" ? -1 : color;
  const tap = (cell: number) => {
    if (!pattern) return;
    if (tool === "pick") {
      const thread = palette[pattern.cells[cell] ?? -1];
      if (thread) {
        setSelected(thread.id);
        setTool("brush");
      }
      return;
    }
    if (tool === "fill") {
      record((p) => {
        if (!p.pattern || p.pattern.cells[cell] === color) return p;
        const cells = floodFill(p.pattern, cell, color);
        return { ...p, pattern: { ...p.pattern, cells, edited: true } };
      });
      return;
    }
    begin();
    paint(cell, value);
    commit();
  };
  const touch: Touch | undefined =
    tool === "pan"
      ? undefined
      : {
          drag: tool === "brush" || tool === "erase",
          tap,
          start: begin,
          over: (cells) => cells.forEach((cell) => paint(cell, value)),
          end: commit,
          cancel,
        };

  const clean = () => {
    if (!pattern) return;
    const cells = cleanStrays(
      pattern,
      palette.map((c) => hexToRgb(c.hex)),
      Number(straySize),
    );
    const count = cells.filter((k, i) => k !== pattern.cells[i]).length;
    if (!count) {
      toast.info("No hay puntos sueltos de ese tamaño.");
      return;
    }
    record((p) => (p.pattern ? { ...p, pattern: { ...p.pattern, cells, edited: true } } : p));
    toast.success(
      `Se cambió el color de ${count.toLocaleString("es")} ${count === 1 ? "punto" : "puntos"}`,
    );
  };

  return (
    <div className={phone ? "photo-step" : "photo-step photo-wide"}>
      <div className="step-drawing">
        <Drawing project={shown} touch={touch} showGrid={grid}>
          {children}
        </Drawing>
      </div>
      <div className="photo-panel">
        <div className="retouch-tools" role="group" aria-label="Herramientas">
          {TOOLS.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant={tool === id ? "default" : "secondary"}
              size="icon"
              aria-label={label}
              title={label}
              aria-pressed={tool === id}
              disabled={!pattern}
              onClick={() => setTool(id)}
            >
              <Icon />
            </Button>
          ))}
        </div>
        <div className="photo-pane">
          {!phone && pattern && (
            <label className="retouch-grid">
              <input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} />
              Mostrar cuadrícula
            </label>
          )}
          {pattern ? (
            <>
              <p>
                {TOOLS.find((t) => t.id === tool)!.label} · {palette[color]?.name}
              </p>
              <div className="retouch-yarns">
                {palette.map((yarn, i) => (
                  <button
                    key={yarn.id}
                    type="button"
                    aria-label={`Color ${yarn.name}`}
                    title={yarn.name}
                    aria-pressed={color === i}
                    style={{ backgroundColor: yarn.hex }}
                    onClick={() => setSelected(yarn.id)}
                  />
                ))}
              </div>
            </>
          ) : (
            <p>Aún no hay patrón que retocar.</p>
          )}
        </div>
        {pattern && (
          <div className="retouch-clean">
            <label>
              <span className="sr-only">Tamaño máximo</span>
              <NativeSelect value={straySize} onChange={setStraySize} options={STRAY_SIZES} />
            </label>
            <Button variant="outline" onClick={clean}>
              Limpiar puntos sueltos
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
