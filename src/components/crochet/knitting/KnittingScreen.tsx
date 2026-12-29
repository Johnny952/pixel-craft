import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { usePhone } from "@/hooks/use-phone";
import type { FabricUpdater } from "@/hooks/use-fabric";
import type { SaveStatus, Updater } from "@/hooks/use-project";
import { useStopwatch } from "@/hooks/use-stopwatch";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { expand } from "@/lib/crochet/fabric/expand";
import { currentStep, moveStep, roundAtoms, setMode } from "@/lib/crochet/fabric/steps";
import type { Fabric, StepMode } from "@/lib/crochet/fabric/types";
import { fabricWarnings, localText, warningText } from "@/lib/crochet/fabric/warnings";
import { fabricKnitting, imageKnitting, type KnittingView } from "@/lib/crochet/knitting";
import { lineKey, notedLines, setLineNote } from "@/lib/crochet/line-notes";
import {
  buildLines,
  colOrigin,
  colorCounts,
  cornerFrom,
  currentBlock,
  lineIndexAt,
  moveProgress,
  rowOrigin,
  type ColOrigin,
  type RowOrigin,
} from "@/lib/crochet/reading";
import { physicalRatio } from "@/lib/crochet/stitches";
import type { Corner, LineNote, Pattern, Progress, Project } from "@/lib/crochet/types";
import { FabricCanvas } from "../fabric/FabricCanvas";
import { PatternCanvas } from "../PatternCanvas";
import { Sheet } from "../shell/Sheet";
import { useSheet } from "../shell/useSheet";
import { WorkShell } from "../shell/WorkShell";
import { Field, NativeSelect } from "../ui";
import { InstructionBox } from "./InstructionBox";
import { KnittingSheet, type KnittingDetails, type SheetFocus } from "./KnittingSheet";

export type KnittingSource =
  | { kind: "image"; project: Project; update: Updater }
  | { kind: "fabric"; fabric: Fabric; track: FabricUpdater };

type Frame = {
  name: string;
  status: SaveStatus;
  onBack(): void;
  onDesign(): void;
  notice?: ReactNode;
  /** Lo que se puede hacer con el trabajo, para «⋯»; recibe el cierre de la hoja. */
  tools?: ((close: (after?: () => void) => void) => ReactNode) | undefined;
};

/** Tejer, igual para una foto que para un tejido. */
export function KnittingScreen({ source, ...frame }: { source: KnittingSource } & Frame) {
  if (source.kind === "fabric")
    return <FabricKnit fabric={source.fabric} track={source.track} {...frame} />;
  const { project, update } = source;
  if (project.pattern)
    return <ImageKnit project={project} pattern={project.pattern} update={update} {...frame} />;
  return <NoPattern {...frame} />;
}

function NoPattern({ name, status, onBack, onDesign, notice, tools }: Frame) {
  const sheet = useSheet("mas");
  return (
    <WorkShell
      name={name}
      status={status}
      onBack={onBack}
      {...(tools && { onMore: sheet.show })}
      controls={null}
      canvas={
        <KnitCanvas notice={notice}>
          <div className="knit-empty">
            <h2>Tu tejido empieza con un patrón</h2>
            <p className="text-muted-foreground">Primero elige una foto y sus colores.</p>
            <Button onClick={onDesign}>Diseñar</Button>
          </div>
        </KnitCanvas>
      }
    >
      {tools && (
        <Sheet title="Más" open={sheet.open} onClose={() => sheet.close()}>
          <div className="knit-sheet">{tools(sheet.close)}</div>
        </Sheet>
      )}
    </WorkShell>
  );
}

/** El dibujo y, encima, los avisos: el dibujo les deja sitio y, si aún no caben, se dice. */
function KnitCanvas({ notice, children }: { notice: ReactNode; children: ReactNode }) {
  const alerts = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const measure = useCallback(() => {
    const box = alerts.current;
    // Contra el sitio entero: así el propio letrero no cambia la respuesta.
    if (box) setMore(box.scrollHeight > box.parentElement!.clientHeight);
  }, []);
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(alerts.current!);
    return () => observer.disconnect();
  }, [measure]);
  return (
    <div className="knit-canvas">
      <div ref={alerts} className="knit-alerts">
        {notice}
      </div>
      {more && <p className="knit-more knit-alerts-more">Desliza para ver más</p>}
      <div className="knit-drawing">{children}</div>
    </div>
  );
}

const modeField = <T extends string>(
  value: T,
  onChange: (value: T) => void,
  options: { value: T; label: string }[],
) => (
  <div className="knit-row">
    <span>Avanzar por</span>
    <select
      className="field"
      aria-label="Avanzar por"
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  </div>
);

function ImageKnit({
  project,
  pattern,
  update,
  ...frame
}: { project: Project; pattern: Pattern; update: Updater } & Frame) {
  const settings = { ...project.settings, cols: pattern.cols, rows: pattern.rows };
  const { progress } = project;
  const { cols, rows, reading, start } = settings;
  const lines = useMemo(
    () => buildLines(settings, progress.mode),
    [cols, rows, reading, start, progress.mode],
  );
  const total = lines.order.length;
  const done = Math.min(total, progress.position);
  const finished = done === total;
  const active = useMemo(
    () => currentBlock(lines, { ...progress, position: done }),
    [lines, progress.mode, progress.step, done],
  );
  const completed = useMemo(() => new Set(lines.order.slice(0, done)), [lines, done]);
  const counts = useMemo(
    () => colorCounts(pattern, project.palette.length),
    [pattern, project.palette.length],
  );
  const current = lineIndexAt(lines, done);
  const line = progress.mode === "col" ? "columna" : reading === "diagonal" ? "diagonal" : "fila";
  const key = lineKey(settings, progress.mode, lines.lines[current] ?? []);
  const note = project.lineNotes?.[key];
  const noted = notedLines(project.lineNotes, settings, progress.mode, lines);

  // Un cambio hecho a mano deja sin sentido la pila de deshacer.
  const set = (patch: Partial<Progress>) =>
    update((p) => ({ ...p, progress: { ...p.progress, ...patch, trail: undefined } }));
  const setStart = (corner: Corner) =>
    update((p) => ({
      ...p,
      settings: { ...p.settings, start: corner },
      progress: { ...p.progress, trail: undefined },
    }));
  const move = useCallback(
    (dir: 1 | -1) => update((p) => ({ ...p, progress: moveProgress(lines, p.progress, dir) })),
    [update, lines],
  );

  const at = (i: number) => lines.lines[i]?.[0] ?? 0;
  const rowOf = (i: number) => Math.floor(at(i) / cols);
  const colOf = (i: number) => at(i) % cols;
  const marks =
    progress.mode === "col"
      ? { col: finished ? undefined : colOf(current), cols: noted.map((n) => colOf(n.line)) }
      : reading === "diagonal"
        ? {}
        : { row: finished ? undefined : rowOf(current), rows: noted.map((n) => rowOf(n.line)) };
  const fromRow = rowOrigin(start);
  const fromCol = colOrigin(start);

  const details: KnittingDetails = {
    done,
    total,
    line,
    index: current,
    count: lines.lines.length,
    onGo: (i) => set({ position: lines.starts[i] ?? 0 }),
    modeField: (
      <>
        {modeField<Progress["mode"]>(progress.mode, (mode) => set({ mode }), [
          { value: "row", label: "Por fila" },
          { value: "col", label: "Por columna" },
          { value: "stitch", label: "Por grupo de puntos" },
        ])}
        {progress.mode === "stitch" && (
          <div className="knit-jump">
            <span>Tamaño del salto</span>
            {[1, 3, 5, 10].map((step) => (
              <Button
                key={step}
                variant={progress.step === step ? "default" : "outline"}
                onClick={() => set({ step })}
              >
                {step}
              </Button>
            ))}
            <input
              className="field"
              type="number"
              aria-label="Salto personalizado"
              min={1}
              max={total}
              value={progress.step}
              onChange={(e) =>
                set({ step: Math.max(1, Math.min(total, Math.round(Number(e.target.value) || 1))) })
              }
            />
          </div>
        )}
      </>
    ),
    note: finished
      ? undefined
      : {
          value: note,
          placeholder: "Por ejemplo: aumento al final",
          write: (patch: LineNote) =>
            update((p) => ({ ...p, lineNotes: setLineNote(p.lineNotes, key, patch) })),
        },
    marks: noted.map((n) => ({
      key: String(n.line),
      label: `${line[0]!.toUpperCase()}${line.slice(1)} ${n.line + 1}`,
      text: n.note.text ?? "Marcada",
      marked: !!n.note.marked,
      go: () => set({ position: lines.starts[n.line] ?? 0 }),
    })),
    yarn: project.palette.map((color, i) => (
      <div key={color.id} className="yarn-count-row">
        <span className="yarn-swatch" style={{ backgroundColor: color.hex }} />
        <div>
          <strong>{color.name}</strong>
          <span>{Math.round(((counts[i] ?? 0) / total) * 100)}% del patrón</span>
        </div>
        <b>{(counts[i] ?? 0).toLocaleString("es")} puntos</b>
      </div>
    )),
    warnings: [],
    order: (
      <>
        <p className="text-muted-foreground">
          {reading === "zigzag"
            ? "Ida y vuelta"
            : reading === "linear"
              ? "Lectura lineal"
              : "Lectura diagonal"}
        </p>
        <Field label="Orden de las filas">
          <NativeSelect<RowOrigin>
            value={fromRow}
            onChange={(row) => setStart(cornerFrom(row, fromCol))}
            options={[
              { value: "b", label: "De abajo hacia arriba" },
              { value: "t", label: "De arriba hacia abajo" },
            ]}
          />
        </Field>
        <Field
          label="Orden de las columnas"
          {...(done > 0 && {
            hint: "Al cambiar el orden se conserva la cantidad de puntos hechos, pero contada desde el nuevo inicio.",
          })}
        >
          <NativeSelect<ColOrigin>
            value={fromCol}
            onChange={(col) => setStart(cornerFrom(fromRow, col))}
            options={[
              { value: "r", label: "De derecha a izquierda" },
              { value: "l", label: "De izquierda a derecha" },
            ]}
          />
        </Field>
      </>
    ),
  };

  return (
    <Knit
      {...frame}
      view={imageKnitting(project)}
      position={`${progress.mode}-${done}`}
      atStart={done === 0}
      details={details}
      worked={project.workedSeconds ?? 0}
      addWorked={(seconds) =>
        update((p) => ({ ...p, workedSeconds: (p.workedSeconds ?? 0) + seconds }))
      }
      clearWorked={() => update((p) => ({ ...p, workedSeconds: undefined }))}
      move={move}
      reset={() => set({ position: 0 })}
      drawing={
        <PatternCanvas
          pattern={pattern}
          palette={project.palette}
          ratio={physicalRatio({ ...project.settings, ...pattern.madeFor })}
          active={active}
          completed={completed}
          start={start}
          marks={marks}
          follow
        />
      }
    />
  );
}

function FabricKnit({ fabric, track, ...frame }: { fabric: Fabric; track: FabricUpdater } & Frame) {
  const { shape, foundation, stitchHeight, rounds, progress } = fabric;
  // El progreso no cambia la geometría: no hace falta volver a repartir puntos al avanzar.
  const { expanded, warnings } = useMemo(() => {
    const expanded = expand(fabric);
    return { expanded, warnings: fabricWarnings(fabric, expanded) };
  }, [shape, foundation, stitchHeight, rounds]);
  const step = useMemo(() => currentStep(fabric, expanded), [expanded, rounds, progress]);
  const index = step ? step.round : rounds.length - 1;
  const round = rounds[index]!;
  const line = shape === "circle" ? "vuelta" : "fila";
  const total = expanded.reduce((sum, r) => sum + r.stitches.length, 0);
  const worked = step
    ? expanded.slice(0, step.round).reduce((sum, r) => sum + r.stitches.length, 0) +
      roundAtoms(fabric, expanded, step.round)
        .slice(0, step.from)
        .reduce((sum, atom) => sum + atom.positions.length, 0)
    : total;

  const move = useCallback(
    (dir: 1 | -1) => track((f) => ({ ...f, progress: moveStep(f, expanded, dir) })),
    [track, expanded],
  );
  const goTo = (i: number) =>
    track((f) => ({ ...f, progress: { mode: f.progress.mode, round: i, done: 0 } }));

  const details: KnittingDetails = {
    done: worked,
    total,
    direction:
      shape === "circle"
        ? "Por el derecho, en sentido antihorario"
        : index % 2 === 0
          ? "De derecha a izquierda"
          : "De izquierda a derecha",
    line,
    index,
    count: rounds.length,
    onGo: goTo,
    modeField: modeField<StepMode>(
      progress.mode,
      (mode) => track((f) => ({ ...f, progress: setMode(f, expanded, mode) })),
      [
        { value: "round", label: `Por ${line}` },
        { value: "group", label: "Por grupo" },
        { value: "stitch", label: "Punto a punto" },
      ],
    ),
    note: step
      ? {
          value: fabric.lineNotes?.[round.id],
          placeholder: "Por ejemplo: cambiar de color al terminar",
          write: (patch: LineNote) =>
            track((f) => ({ ...f, lineNotes: setLineNote(f.lineNotes, round.id, patch) })),
        }
      : undefined,
    marks: rounds.flatMap((r, i) => {
      const note = fabric.lineNotes?.[r.id];
      if (!note) return [];
      return {
        key: r.id,
        label: `${line === "vuelta" ? "Vuelta" : "Fila"} ${i + 1}`,
        text: note.text ?? "Marcada",
        marked: !!note.marked,
        go: () => goTo(i),
      };
    }),
    yarn: (
      <div className="yarn-count-row">
        <span className="yarn-swatch" style={{ backgroundColor: fabric.color }} />
        <div>
          <strong>Un solo color</strong>
          <span>Todo el tejido</span>
        </div>
        <b>{total.toLocaleString("es")} puntos</b>
      </div>
    ),
    // Los de zona van al final: los de la propia vuelta dicen qué corregir.
    warnings: step
      ? [...(warnings[step.round] ?? [])]
          .sort((a, b) => Number(a.kind === "zone") - Number(b.kind === "zone"))
          // Dos cambios iguales dan el mismo texto: la clave es el punto.
          .map((w) => ({
            key: w.kind === "zone" ? w.position : w.kind,
            text: localText(shape, warningText(w)),
          }))
      : [],
  };

  return (
    <Knit
      {...frame}
      view={fabricKnitting(fabric, expanded, warnings)}
      position={`${progress.mode}-${progress.round}-${progress.done}`}
      atStart={progress.round === 0 && (step?.from ?? 1) === 0}
      details={details}
      worked={fabric.workedSeconds ?? 0}
      addWorked={(seconds) =>
        track((f) => ({ ...f, workedSeconds: (f.workedSeconds ?? 0) + seconds }))
      }
      clearWorked={() => track((f) => ({ ...f, workedSeconds: undefined }))}
      move={move}
      reset={() => goTo(0)}
      drawing={
        <FabricCanvas fabric={fabric} expanded={expanded} warnings={warnings} step={step} follow />
      }
    />
  );
}

function Knit({
  name,
  status,
  onBack,
  onDesign,
  notice,
  tools,
  view,
  position,
  atStart,
  details,
  worked,
  addWorked,
  clearWorked,
  move,
  reset,
  drawing,
}: Frame & {
  view: KnittingView;
  position: string;
  atStart: boolean;
  details: KnittingDetails;
  worked: number;
  addWorked(seconds: number): void;
  clearWorked(): void;
  move(dir: 1 | -1): void;
  reset(): void;
  drawing: ReactNode;
}) {
  const phone = usePhone();
  const sheet = useSheet("mas");
  const [focus, setFocus] = useState<SheetFocus | null>(null);
  const unfinished = !view.finished;
  const awake = useWakeLock(unfinished);
  const [timing, setTiming] = useState(false);
  const running = timing && unfinished;
  const pending = useStopwatch(running, addWorked);

  // En escritorio todo está al lado: una hoja que quedara abierta sin nada propio sobra.
  useEffect(() => {
    if (!phone && !tools && sheet.open) sheet.close();
  }, [phone, sheet.open, tools]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (sheet.open || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target instanceof Element ? e.target : null;
      // Los campos escriben y la instrucción que se desplaza usa estas teclas para leer.
      if (target?.closest('input,select,textarea,[role="dialog"],.knit-text[tabindex]')) return;
      // Sobre un botón, espacio y Enter hacen solo lo suyo.
      if (e.key === " " && target?.closest('button,a,[role="button"]')) return;
      const dir = ["ArrowRight", "ArrowDown", " "].includes(e.key)
        ? 1
        : ["ArrowLeft", "ArrowUp"].includes(e.key)
          ? -1
          : 0;
      if (!dir) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [move, sheet.open]);

  const panel = (
    <KnittingSheet
      details={details}
      awake={awake}
      time={{
        seconds: worked + pending,
        running,
        finished: !unfinished,
        toggle: () => setTiming(!timing),
        clear: () => {
          if (window.confirm("¿Poner a cero el tiempo de tejido?")) clearWorked();
        },
      }}
      focus={focus}
      onDesign={() => sheet.close(onDesign)}
      onContinue={phone ? () => sheet.close() : undefined}
      onReset={() => {
        if (window.confirm("¿Reiniciar el progreso del tejido?")) reset();
      }}
    />
  );
  const openSheet = (target: SheetFocus | null) => {
    setFocus(target);
    if (phone) sheet.show();
  };

  return (
    <WorkShell
      name={name}
      status={status}
      onBack={onBack}
      progress={view.percent}
      {...(!phone && { aside: panel })}
      {...((phone || tools) && {
        onMore: () => {
          setFocus(null);
          sheet.show();
        },
      })}
      canvas={<KnitCanvas notice={notice}>{drawing}</KnitCanvas>}
      controls={
        <>
          <InstructionBox
            key={position}
            view={view}
            onNotice={() =>
              openSheet({ target: view.notice?.kind === "warning" ? "warnings" : "note" })
            }
          />
          <div className="knit-actions">
            <Button variant="outline" disabled={atStart} onClick={() => move(-1)}>
              <ArrowLeft />
              Anterior
            </Button>
            <Button disabled={!unfinished} onClick={() => move(1)}>
              Siguiente
              <ArrowRight />
            </Button>
          </div>
        </>
      }
    >
      {(phone || tools) && (
        <Sheet title="Más" open={sheet.open} onClose={() => sheet.close()}>
          {phone && panel}
          {tools && <div className="knit-sheet">{tools(sheet.close)}</div>}
        </Sheet>
      )}
    </WorkShell>
  );
}
