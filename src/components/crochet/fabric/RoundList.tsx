import { useEffect, useRef } from "react";
import { motifText } from "@/lib/crochet/fabric/steps";
import { localText, warningText } from "@/lib/crochet/fabric/warnings";
import type { RoundEditor } from "./useRoundEditor";

/** Todas las vueltas y lo que se puede hacer con la elegida; en una hoja, cualquier toque la cierra. */
export function RoundList({ editor, onClose }: { editor: RoundEditor; onClose(): void }) {
  const { shape, rounds, warnings, index } = editor;
  const noun = shape === "circle" ? "Vuelta" : "Fila";
  const current = useRef<HTMLButtonElement>(null);
  /** Las acciones van sobre la vuelta elegida: tiene que estar a la vista. */
  // Con llaves: scrollIntoView devuelve una promesa y React la tomaría por la limpieza.
  useEffect(() => {
    current.current?.scrollIntoView?.({ block: "nearest" });
  }, [index]);
  const run = (action: () => void) => () => {
    action();
    onClose();
  };
  return (
    <div className="round-list">
      <ol aria-label={`${noun}s`}>
        {rounds.map((r, i) => {
          const first = warnings[i]?.[0];
          return (
            <li key={r.id}>
              <button
                ref={i === index ? current : undefined}
                type="button"
                aria-current={i === index ? "true" : undefined}
                onClick={run(() => editor.choose(i))}
              >
                <span>
                  {noun} {i + 1}: {motifText(r.motif)} ×{r.repeats}
                </span>
                {first && <small>{localText(shape, warningText(first))}</small>}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="round-list-actions">
        <button type="button" onClick={run(() => editor.addRound())}>
          Agregar
        </button>
        <button type="button" onClick={run(() => editor.duplicateRound())}>
          Duplicar
        </button>
        <button type="button" onClick={run(() => editor.deleteRound())}>
          Eliminar
        </button>
        {index < rounds.length - 1 && (
          <button type="button" className="wide" onClick={run(() => editor.adjust())}>
            Ajustar desde aquí hacia afuera
          </button>
        )}
      </div>
    </div>
  );
}
