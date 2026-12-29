import { Bookmark, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { clock } from "@/hooks/use-stopwatch";
import { MAX_NOTE } from "@/lib/crochet/line-notes";
import type { LineNote } from "@/lib/crochet/types";
import { LineField } from "../ui";

/** La parte que hay que enseñar; un objeto nuevo en cada toque. */
export type SheetFocus = { target: "note" | "warnings" };

/** Lo que cambia entre foto y tejido. */
export type KnittingDetails = {
  done: number;
  total: number;
  direction?: string;
  /** «fila», «columna», «diagonal» o «vuelta». */
  line: string;
  /** La línea actual, contada desde 0. */
  index: number;
  count: number;
  onGo(index: number): void;
  modeField: ReactNode;
  note?: { value?: LineNote | undefined; placeholder: string; write(patch: LineNote): void } | undefined;
  marks: { key: string; label: string; text: string; marked: boolean; go(): void }[];
  yarn: ReactNode;
  warnings: { key: string | number; text: string }[];
  order?: ReactNode;
};

export function KnittingSheet({
  details,
  awake,
  time,
  focus,
  onDesign,
  onContinue,
  onReset,
}: {
  details: KnittingDetails;
  awake: boolean;
  time: {
    seconds: number;
    running: boolean;
    finished: boolean;
    toggle(): void;
    clear(): void;
  };
  focus: SheetFocus | null;
  onDesign(): void;
  /** Solo en la hoja del teléfono. */
  onContinue?: (() => void) | undefined;
  onReset(): void;
}) {
  const { done, total, line, index, note, marks, warnings } = details;
  const noteSection = useRef<HTMLElement>(null);
  const warningSection = useRef<HTMLElement>(null);

  // El teclado en pantalla achica la vista: el campo enfocado debe seguir a la vista.
  useEffect(() => {
    const viewport = window.visualViewport;
    const reveal = () => {
      const field = document.activeElement;
      if (field?.matches(".knit-sheet :is(input, textarea)"))
        field.scrollIntoView?.({ block: "nearest" });
    };
    viewport?.addEventListener("resize", reveal);
    return () => viewport?.removeEventListener("resize", reveal);
  }, []);

  useEffect(() => {
    if (!focus) return;
    // La hoja enfoca su primer control al abrirse: esto va después.
    const timer = setTimeout(() => {
      const section = (focus.target === "note" ? noteSection : warningSection).current;
      section?.scrollIntoView?.({ block: "start" });
      section?.focus({ preventScroll: true });
    });
    return () => clearTimeout(timer);
  }, [focus]);

  return (
    <div className="knit-sheet">
      <section>
        <progress aria-label="Progreso del tejido" value={done} max={total} />
        <p>
          {done.toLocaleString("es")} de {total.toLocaleString("es")} puntos
        </p>
        {details.direction && <p className="text-muted-foreground">{details.direction}</p>}
        {awake && <p className="text-muted-foreground">La pantalla seguirá encendida mientras tejes.</p>}
      </section>

      {details.modeField}

      <div className="knit-row">
        <span>Tiempo</span>
        <div>
          <strong role="timer" aria-label="Tiempo de tejido">
            {clock(time.seconds)}
          </strong>
          {!time.finished && (
            <Button
              variant={time.running ? "default" : "outline"}
              // Con el puntero se suelta el foco, para que el espacio siga avanzando.
              onClick={(e) => {
                time.toggle();
                if (e.detail > 0) e.currentTarget.blur();
              }}
            >
              {time.running ? <Pause /> : <Play />}
              {time.running ? "Pausar" : "Empezar"}
            </Button>
          )}
          {!time.running && time.seconds > 0 && (
            <Button variant="ghost" onClick={time.clear}>
              <RotateCcw />
              Poner a cero
            </Button>
          )}
        </div>
      </div>

      <div className="knit-row">
        <span>Ir a otra {line}</span>
        <LineField label={`Ir a otra ${line}`} line={index} count={details.count} onGo={details.onGo} />
      </div>

      {note && (
        <section ref={noteSection} tabIndex={-1}>
          <div className="knit-row">
            <span>
              Nota de la {line} {index + 1}
            </span>
            <Button
              variant={note.value?.marked ? "default" : "outline"}
              aria-pressed={!!note.value?.marked}
              onClick={() => note.write({ marked: !note.value?.marked })}
            >
              <Bookmark />
              Marcar {line} {index + 1}
            </Button>
          </div>
          <textarea
            className="field"
            aria-label={`Nota de la ${line} ${index + 1}`}
            rows={2}
            maxLength={MAX_NOTE}
            placeholder={note.placeholder}
            value={note.value?.text ?? ""}
            onChange={(e) => note.write({ text: e.target.value })}
          />
        </section>
      )}

      <div className="knit-row">
        <span>Volver a cambiar el diseño</span>
        <Button variant="outline" onClick={onDesign}>
          Diseñar
        </Button>
      </div>

      {onContinue && (
        <Button className="knit-continue" onClick={onContinue}>
          Seguir tejiendo
        </Button>
      )}

      <section>
        <h3>Marcas</h3>
        {marks.length ? (
          <ul aria-label="Notas y marcas">
            {marks.map((mark) => (
              <li key={mark.key}>
                <button type="button" onClick={mark.go}>
                  <Bookmark aria-hidden className={mark.marked ? "marked" : undefined} />
                  <b>{mark.label}</b>
                  <span>{mark.text}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Todavía no has anotado ni marcado nada.</p>
        )}
      </section>

      <section>
        <h3>Hilo por color</h3>
        {details.yarn}
      </section>

      <section ref={warningSection} tabIndex={-1}>
        <h3>Avisos</h3>
        {warnings.length ? (
          <ul aria-label="Avisos" className="knit-warnings">
            {warnings.map(({ key, text }) => (
              <li key={key}>{text}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No hay avisos en esta {line}.</p>
        )}
      </section>

      {details.order && (
        <section>
          <h3>Orden de lectura</h3>
          {details.order}
        </section>
      )}

      <Button variant="ghost" onClick={onReset}>
        <RotateCcw />
        Reiniciar progreso
      </Button>
    </div>
  );
}
