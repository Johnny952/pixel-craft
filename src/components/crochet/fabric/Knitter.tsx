import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Check,
  CircleCheck,
  MoveRight,
  Pause,
  Play,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FabricUpdater } from "@/hooks/use-fabric";
import { clock, useStopwatch } from "@/hooks/use-stopwatch";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { expand } from "@/lib/crochet/fabric/expand";
import { currentStep, moveStep, roundAtoms, setMode } from "@/lib/crochet/fabric/steps";
import type { Fabric, StepMode } from "@/lib/crochet/fabric/types";
import { fabricWarnings, localText, warningText } from "@/lib/crochet/fabric/warnings";
import { MAX_NOTE, setLineNote } from "@/lib/crochet/line-notes";
import type { LineNote } from "@/lib/crochet/types";
import { Field, LineField, NativeSelect } from "../ui";
import { FabricCanvas } from "./FabricCanvas";

const MAX_ZONES = 3;

export function Knitter({ fabric, track }: { fabric: Fabric; track: FabricUpdater }) {
  const { shape, foundation, stitchHeight, rounds, progress } = fabric;
  const circle = shape === "circle";
  // El avance, las notas y el tiempo no cambian el dibujo ni los avisos.
  const { expanded, warnings } = useMemo(() => {
    const expanded = expand(fabric);
    return { expanded, warnings: fabricWarnings(fabric, expanded) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, foundation, stitchHeight, rounds]);

  // Un segundo del cronómetro o una nota no mueven el paso: que no se repinten las marcas.
  const step = useMemo(
    () => currentStep(fabric, expanded),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expanded, rounds, progress],
  );
  const done = !step;
  const index = step ? step.round : rounds.length - 1;
  const round = rounds[index]!;
  const line = circle ? "vuelta" : "fila";
  const Line = circle ? "Vuelta" : "Fila";
  const atStart = progress.round === 0 && (step?.from ?? 1) === 0;

  const atoms = step ? roundAtoms(fabric, expanded, step.round) : [];
  // Por vuelta, lo que no es tejer puntos no tiene paso propio: se dice junto a la vuelta.
  const extra = progress.mode === "round" ? atoms.filter((a) => a.kind !== "work") : [];
  const before = extra.filter((a) => a.kind === "start" || a.kind === "climb");
  const after = extra.filter((a) => a.kind === "join" || a.kind === "turn");

  const total = expanded.reduce((sum, r) => sum + r.stitches.length, 0);
  const worked = step
    ? expanded.slice(0, step.round).reduce((sum, r) => sum + r.stitches.length, 0) +
      atoms.slice(0, step.from).reduce((sum, a) => sum + a.positions.length, 0)
    : total;

  const lines = step ? warnings[step.round]! : [];
  const zones = lines.filter((w) => w.kind === "zone");
  const shown = [...lines.filter((w) => w.kind !== "zone"), ...zones.slice(0, MAX_ZONES)];
  const hidden = zones.length - MAX_ZONES;

  const awake = useWakeLock(!done);
  const [timing, setTiming] = useState(false);
  const running = timing && !done;
  const seconds =
    (fabric.workedSeconds ?? 0) +
    useStopwatch(running, (s) =>
      track((f) => ({ ...f, workedSeconds: (f.workedSeconds ?? 0) + s })),
    );

  const move = useCallback(
    (direction: 1 | -1) => track((f) => ({ ...f, progress: moveStep(f, expanded, direction) })),
    [track, expanded],
  );
  const goTo = (i: number) =>
    track((f) => ({ ...f, progress: { mode: f.progress.mode, round: i, done: 0 } }));

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (
        e.key === " " &&
        e.target instanceof Element &&
        e.target.closest('button,a,[role="button"]')
      )
        return;
      if (["ArrowRight", "ArrowDown", " "].includes(e.key)) {
        e.preventDefault();
        move(1);
      } else if (["ArrowLeft", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        move(-1);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [move]);

  const note = fabric.lineNotes?.[round.id];
  const writeNote = (patch: LineNote) =>
    track((f) => ({ ...f, lineNotes: setLineNote(f.lineNotes, round.id, patch) }));
  const noted = rounds.flatMap((r, i) => {
    const found = fabric.lineNotes?.[r.id];
    return found ? [{ id: r.id, i, ...found }] : [];
  });
  const goLabel = `Ir a ${line}`;
  const nextName = { round: line, group: "grupo", stitch: "punto" }[progress.mode];

  return (
    <div className="studio-grid tracker-grid knit-grid">
      <aside className="studio-sidebar space-y-5">
        <div className="section-heading">
          <h3>Tu sesión de tejido</h3>
          <CircleCheck className="text-primary h-4 w-4" />
        </div>
        <Field label="Modo de avance">
          <NativeSelect<StepMode>
            value={progress.mode}
            onChange={(mode) => track((f) => ({ ...f, progress: setMode(f, expanded, mode) }))}
            options={[
              { value: "round", label: `Por ${line}` },
              { value: "group", label: "Por grupo" },
              { value: "stitch", label: "Punto a punto" },
            ]}
          />
        </Field>
        <div className="tracker-progress">
          <div className="flex justify-between items-baseline">
            <span className="label-xs">Progreso del tejido</span>
            <strong>{Math.floor((worked / total) * 100)}%</strong>
          </div>
          <progress aria-label="Progreso del tejido" value={worked} max={total} />
          <p>
            {worked} de {total} puntos
          </p>
          {awake && <p>La pantalla seguirá encendida mientras tejes.</p>}
        </div>
        <div className="tracker-time">
          <span className="label-xs">Tiempo de tejido</span>
          <strong role="timer" aria-label="Tiempo de tejido">
            {clock(seconds)}
          </strong>
          <div>
            {!done && (
              <Button
                variant={running ? "default" : "outline"}
                size="sm"
                onClick={(e) => {
                  setTiming(!timing);
                  if (e.detail > 0) e.currentTarget.blur();
                }}
              >
                {running ? <Pause /> : <Play />}
                {running ? "Pausar" : "Empezar"}
              </Button>
            )}
            {!running && seconds > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => {
                  if (window.confirm("¿Poner a cero el tiempo de tejido?"))
                    track((f) => ({ ...f, workedSeconds: undefined }));
                }}
              >
                <RotateCcw />
                Poner a cero
              </Button>
            )}
          </div>
        </div>
        <div className="space-y-3">
          <Field label={goLabel}>
            <LineField label={goLabel} line={index} count={rounds.length} onGo={goTo} />
          </Field>
          <Button
            variant="ghost"
            size="sm"
            className="w-full text-muted-foreground"
            onClick={() => {
              if (window.confirm("¿Reiniciar el progreso del tejido?")) goTo(0);
            }}
          >
            <RotateCcw />
            Reiniciar progreso
          </Button>
        </div>
      </aside>

      <div className="studio-center">
        <div className="editor-toolbar">
          <span className="flex items-center gap-2 text-sm font-medium">
            <span className="live-dot" />
            {done ? "Tejido completado" : "Tu tejido"}
          </span>
          <span className="text-xs text-muted-foreground">
            {circle
              ? "Por el derecho, en sentido antihorario"
              : index % 2 === 0
                ? "De derecha a izquierda"
                : "De izquierda a derecha"}
          </span>
        </div>
        <FabricCanvas fabric={fabric} expanded={expanded} warnings={warnings} step={step} />
        <section className="reading-strip" aria-label="Paso actual">
          <span className="label-xs">
            {Line} {index + 1} de {rounds.length}
          </span>
          {before.map((a) => (
            <p key={a.kind}>{a.text}</p>
          ))}
          <p aria-live="polite">{step ? step.text : "¡Tejido terminado!"}</p>
          {after.map((a) => (
            <p key={a.kind}>{a.text}</p>
          ))}
          {!done && note && (
            <p className="line-note">
              <Bookmark aria-label="Marcada" className={note.marked ? "marked" : "hidden"} />
              {note.text ?? "Marcada"}
            </p>
          )}
        </section>
        {shown.map((w) => (
          <p key={w.kind === "zone" ? w.position : w.kind} className="fabric-warning">
            <TriangleAlert aria-hidden="true" />
            <span>{localText(shape, warningText(w))}</span>
          </p>
        ))}
        {hidden > 0 && (
          <p className="text-xs text-muted-foreground">
            Y {hidden} {hidden === 1 ? "aviso" : "avisos"} más en esta {line}.
          </p>
        )}
        <div className="tracker-navigation">
          <Button variant="outline" size="lg" disabled={atStart} onClick={() => move(-1)}>
            <ArrowLeft />
            Anterior
          </Button>
          <Button size="lg" disabled={done} onClick={() => move(1)}>
            {done ? <Check /> : <MoveRight />}
            {done ? "Completado" : `Siguiente ${nextName}`}
          </Button>
        </div>
        <div className="line-notes">
          {!done && (
            <>
              <div className="line-notes-head">
                <label htmlFor="line-note">
                  Nota de la {line} {index + 1}
                </label>
                <Button
                  variant={note?.marked ? "default" : "outline"}
                  size="sm"
                  aria-pressed={!!note?.marked}
                  onClick={() => writeNote({ marked: !note?.marked })}
                >
                  <Bookmark />
                  Marcar {line} {index + 1}
                </Button>
              </div>
              <textarea
                id="line-note"
                className="field"
                rows={2}
                maxLength={MAX_NOTE}
                placeholder="Por ejemplo: cambiar de color al terminar"
                value={note?.text ?? ""}
                onChange={(e) => writeNote({ text: e.target.value })}
              />
            </>
          )}
          {noted.length > 0 && (
            <ul aria-label="Notas y marcas">
              {noted.map(({ id, i, text, marked }) => (
                <li key={id}>
                  <button type="button" onClick={() => goTo(i)}>
                    <Bookmark className={marked ? "marked" : undefined} aria-hidden="true" />
                    <b>
                      {Line} {i + 1}
                    </b>
                    <span>{text ?? "Marcada"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
