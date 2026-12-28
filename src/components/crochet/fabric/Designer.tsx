import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Minus,
  Plus,
  Redo2,
  Trash2,
  TriangleAlert,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FabricUpdater } from "@/hooks/use-fabric";
import { STITCH_IDS, STITCHES } from "@/lib/crochet/fabric/catalogue";
import {
  addRound,
  adjustFrom,
  changeStitch,
  deleteRound,
  duplicateRound,
  flatten,
  restoreStitch,
  setMotif,
  setRepeats,
  type Edit,
} from "@/lib/crochet/fabric/edit";
import { expand } from "@/lib/crochet/fabric/expand";
import { motifText, rewindProgress } from "@/lib/crochet/fabric/steps";
import type { Fabric, Round, StitchId } from "@/lib/crochet/fabric/types";
import {
  fabricWarnings,
  localText,
  warningText,
  type Warning,
} from "@/lib/crochet/fabric/warnings";
import { Field, NativeSelect, NumberField } from "../ui";
import { FabricCanvas, type Selection } from "./FabricCanvas";
import { StitchPicker } from "./StitchPicker";

type Scope = "round" | "repeat" | "one";
/** La vuelta se recuerda por su id: su número cambia al agregar o eliminar otras. */
type Chosen = { id: string; position: number | null };
/** Un aviso vale mientras el diseño siga como quedó en `of`. */
type Notice = { text: string; undo: boolean; of: Fabric };
type Side = "top" | "bottom";

const MAX_ZONES = 3;
const STITCH_OPTIONS = STITCH_IDS.map((id) => ({ value: id, label: STITCHES[id].name }));

const loose = (n: number) => (n === 1 ? "1 cambio suelto" : `${n} cambios sueltos`);
const changeless = (r: Round) => Object.keys(r.changes).length === 0;
const sameDesign = (a: Fabric, b: Fabric) =>
  a.rounds === b.rounds &&
  a.name === b.name &&
  a.color === b.color &&
  a.gaugeCm === b.gaugeCm &&
  a.stitchHeight === b.stitchHeight;

/** Los campos con texto propio tienen su propio deshacer. */
function editsText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === "TEXTAREA") return true;
  return target instanceof HTMLInputElement && !["color", "range", "radio"].includes(target.type);
}

/** Si hay aviso de ancho y sin los cambios sueltos la vuelta quedaría plana. */
function onlyLoose(f: Fabric, index: number, warnings: Warning[]): boolean {
  const round = f.rounds[index]!;
  if (!warnings.some((w) => w.kind === "width") || changeless(round)) return false;
  const rounds = f.rounds.slice(0, index + 1);
  rounds[index] = { ...round, changes: {} };
  return fabricWarnings({ ...f, rounds })[index]!.length === 0;
}

/** El cambio suelto que más empuja un aviso de ancho, si sin los cambios no habría aviso. */
function culprit(f: Fabric, index: number, warnings: Warning[]): number | null {
  const round = f.rounds[index]!;
  const width = warnings.find((w) => w.kind === "width");
  const changes = Object.entries(round.changes);
  if (!width || changes.length === 0 || warnings.some((w) => w.kind === "zone")) return null;
  const rounds = f.rounds.slice(0, index + 1);
  rounds[index] = { ...round, changes: {} };
  if (fabricWarnings({ ...f, rounds })[index]!.some((w) => w.kind === "width")) return null;
  const push = ([at, stitch]: [string, StitchId]) =>
    (STITCHES[stitch].width - STITCHES[round.motif[Number(at) % round.motif.length]!].width) *
    Math.sign(width.ratio);
  return Number(changes.reduce((a, b) => (push(b) > push(a) ? b : a))[0]);
}

export function Designer({
  fabric,
  design,
  undo,
  redo,
  canUndo,
  canRedo,
}: {
  fabric: Fabric;
  design: FabricUpdater;
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
}) {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [scope, setScope] = useState<Scope>("one");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [side, setSide] = useState<Side>("bottom");
  const usedAt = useRef(0);
  const [extra, setExtra] = useState<StitchId>("cadena");

  const { shape, foundation, stitchHeight, rounds } = fabric;
  const { expanded, warnings } = useMemo(() => {
    const e = expand(fabric);
    return { expanded: e, warnings: fabricWarnings(fabric, e) };
    // El nombre, el color y el progreso no cambian la forma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, foundation, stitchHeight, rounds]);

  const circle = shape === "circle";
  const noun = circle ? "vuelta" : "fila";
  const Noun = circle ? "Vuelta" : "Fila";
  // Las dos palabras son femeninas: basta con cambiar una por otra.
  const local = (text: string) => localText(fabric.shape, text);

  // Lo elegido puede haber desaparecido con una edición o al deshacer.
  const index = chosen ? rounds.findIndex((r) => r.id === chosen.id) : -1;
  const round = rounds[index];
  const position =
    round && chosen?.position != null && chosen.position < round.motif.length * round.repeats
      ? chosen.position
      : null;
  const selection = useMemo<Selection | null>(
    () => (position === null ? null : { round: index, position }),
    [index, position],
  );
  const shown = notice && sameDesign(notice.of, fabric) ? notice : null;

  const { flat, widest, restorable } = useMemo(() => {
    if (index < 0) return { flat: null, widest: null, restorable: false };
    return {
      flat: flatten(fabric, index),
      widest: culprit(fabric, index, warnings[index]!),
      restorable: onlyLoose(fabric, index, warnings[index]!),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, warnings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || editsText(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  // Dónde se usó el último control, para que el aviso salga en la otra mitad de la ventana.
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      usedAt.current = e.clientY;
    };
    const onKey = (e: KeyboardEvent) => {
      if (!(e.target instanceof Element)) return;
      const { top, height } = e.target.getBoundingClientRect();
      usedAt.current = top + height / 2;
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  function tell(next: Notice) {
    setNotice(next);
    setSide(usedAt.current > window.innerHeight / 2 ? "top" : "bottom");
  }

  function choose(id: string, at: number | null) {
    setChosen({ id, position: at });
    // El mismo toque puede haber aplicado un número a medio escribir: ese aviso nuevo se queda.
    if (id !== chosen?.id) setNotice((now) => (now === notice ? null : now));
  }

  /** Lo que dice el aviso si `next` hace retroceder el avance a una vuelta que sigue ahí. */
  function rewound(next: Fabric): string {
    const from = fabric.progress;
    const to = rewindProgress(fabric, next);
    if (to.round >= next.rounds.length) return "";
    if (to.round === from.round && to.done === from.done) return "";
    return `El avance volvió al inicio de la ${noun} ${to.round + 1}`;
  }

  /** Aplica una edición. Con `ask`, pregunta antes de borrar cambios sueltos; si no, lo cuenta. */
  function apply(edit: Edit, { ask = false, done = "" } = {}): boolean {
    if (!edit.ok) {
      tell({ text: local(edit.reason), undo: false, of: fabric });
      return false;
    }
    if (edit.fabric === fabric) return false;
    const { erased } = edit;
    if (ask && erased > 0) {
      const verb = erased === 1 ? "Se borrará" : "Se borrarán";
      if (!window.confirm(`${verb} ${loose(erased)}. ¿Continuar?`)) return false;
    }
    const lost =
      !ask && erased > 0 ? `${erased === 1 ? "Se borró" : "Se borraron"} ${loose(erased)}` : "";
    const text = [done || lost, rewound(edit.fabric)].filter(Boolean).join(". ");
    design(() => edit.fabric);
    if (text) tell({ text, undo: true, of: edit.fabric });
    else setNotice(null);
    return true;
  }

  /** Agrega o duplica, y elige la vuelta nueva. */
  function insert(edit: Edit, at: number) {
    if (apply(edit) && edit.ok) setChosen({ id: edit.fabric.rounds[at]!.id, position: null });
  }

  function adjust() {
    const edit = adjustFrom(fabric, index);
    if (edit.ok && edit.fabric === fabric)
      tell({ text: "No hay nada que se pueda ajustar", undo: false, of: fabric });
    else apply(edit, { ask: true });
  }

  return (
    <div className="fabric-grid">
      <div role="status" className="fabric-status" data-side={side}>
        {shown && (
          <p className="fabric-notice">
            <span>{shown.text}</span>
            {shown.undo && (
              <Button
                variant="outline"
                size="sm"
                aria-label="Deshacer el último cambio"
                onClick={undo}
              >
                Deshacer
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cerrar el aviso"
              onClick={() => setNotice(null)}
            >
              <X />
            </Button>
          </p>
        )}
      </div>
      <div className="fabric-drawing">
        <div className="fabric-history">
          <Button variant="outline" size="sm" disabled={!canUndo} onClick={undo}>
            <Undo2 />
            Deshacer
          </Button>
          <Button variant="outline" size="sm" disabled={!canRedo} onClick={redo}>
            <Redo2 />
            Rehacer
          </Button>
        </div>
        <FabricCanvas
          fabric={fabric}
          expanded={expanded}
          warnings={warnings}
          selection={selection}
          onSelect={(s) => (s ? choose(rounds[s.round]!.id, s.position) : setChosen(null))}
        />
      </div>

      <div className="fabric-side">
        <section className="studio-sidebar fabric-panel" aria-label="Cambiar el tejido">
          {round ? (
            <RoundPanel
              // Lo escrito a medias no pasa de una vuelta a otra.
              key={round.id}
              {...{ fabric, round, index, position, noun, Noun, local, apply }}
              warnings={warnings[index]!}
              flat={flat}
              widest={widest}
              restorable={restorable}
              scope={scope}
              setScope={setScope}
              extra={extra}
              setExtra={setExtra}
              onAdjust={adjust}
              onDuplicate={() => insert(duplicateRound(fabric, index), index + 1)}
            />
          ) : (
            <p className="fabric-hint">
              Toca un punto en el dibujo o elige una {noun} en la lista para cambiarla.
            </p>
          )}
        </section>

        <section className="studio-sidebar" aria-label={`Lista de ${noun}s`}>
          <ol className="fabric-rounds" aria-label={`${Noun}s`}>
            {rounds.map((r, i) => {
              const [first, ...more] = warnings[i]!;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-current={i === index ? "true" : undefined}
                    onClick={() => choose(r.id, null)}
                  >
                    <strong>
                      {Noun} {i + 1}:
                    </strong>{" "}
                    <span>
                      {motifText(r.motif)} ×{r.repeats}
                    </span>{" "}
                    {first ? (
                      <small className="fabric-warning">
                        <TriangleAlert aria-hidden="true" />
                        {local(warningText(first))}
                        {more.length > 0 && ` y ${more.length} más`}
                      </small>
                    ) : (
                      <small className="fabric-flat">✓ Plana (estimado)</small>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          <Button
            variant="outline"
            size="sm"
            onClick={() => insert(addRound(fabric), rounds.length)}
          >
            <Plus />
            Agregar {noun}
          </Button>
        </section>

        <section className="studio-sidebar fabric-fields" aria-label="Tu hilo y tu punto">
          <Field label="Color">
            <input
              type="color"
              className="field"
              value={fabric.color}
              onChange={(e) => {
                const color = e.target.value;
                design((f) => ({ ...f, color }));
              }}
            />
          </Field>
          <Field label="Ancho del punto (cm)">
            <NumberField
              value={fabric.gaugeCm}
              min={0.1}
              max={5}
              decimals
              onChange={(gaugeCm) => design((f) => ({ ...f, gaugeCm }))}
            />
          </Field>
          <Field label="Alto de tu punto (%)" hint="100 es lo habitual. Súbelo si tejes suelto.">
            <NumberField
              value={stitchHeight}
              min={80}
              max={125}
              onChange={(value) => design((f) => ({ ...f, stitchHeight: value }))}
            />
          </Field>
        </section>
      </div>
    </div>
  );
}

function RoundPanel({
  fabric,
  round,
  index,
  position,
  noun,
  Noun,
  local,
  apply,
  warnings,
  flat,
  widest,
  restorable,
  scope,
  setScope,
  extra,
  setExtra,
  onAdjust,
  onDuplicate,
}: {
  fabric: Fabric;
  round: Round;
  index: number;
  position: number | null;
  noun: string;
  Noun: string;
  local(text: string): string;
  apply(edit: Edit, options?: { ask?: boolean; done?: string }): boolean;
  warnings: Warning[];
  flat: Edit | null;
  widest: number | null;
  /** Basta con volver a los puntos originales: cambiar las repeticiones borraría lo hecho. */
  restorable: boolean;
  scope: Scope;
  setScope(s: Scope): void;
  extra: StitchId;
  setExtra(s: StitchId): void;
  onAdjust(): void;
  onDuplicate(): void;
}) {
  const { motif, repeats, changes } = round;
  const slot = position === null ? undefined : motif[position % motif.length];
  const stitch = position === null ? undefined : (changes[position] ?? slot);
  const reach = position === null ? "round" : scope;
  const value =
    reach === "one"
      ? stitch
      : reach === "repeat"
        ? slot
        : motif.every((s) => s === motif[0])
          ? motif[0]
          : undefined;

  const zones = warnings.filter((w) => w.kind === "zone");
  const others = warnings.filter((w) => w.kind !== "zone");
  const lines = [...others, ...zones.slice(0, MAX_ZONES)];
  const hidden = zones.length - MAX_ZONES;
  const last = index === fabric.rounds.length - 1;

  const move = (from: number, to: number) => {
    const next = [...motif];
    next.splice(to, 0, ...next.splice(from, 1));
    apply(setMotif(fabric, index, next));
  };
  const restore = (at: number) => (
    <Button
      variant="outline"
      size="sm"
      aria-label={`Volver al punto original (punto ${at + 1})`}
      onClick={() => apply(restoreStitch(fabric, index, at))}
    >
      Volver al punto original
    </Button>
  );

  return (
    <>
      <h2>
        {Noun} {index + 1}
      </h2>
      <p className="fabric-motif">{motifText(motif)}</p>
      <RepeatsField value={repeats} onCommit={(n) => apply(setRepeats(fabric, index, n))} />

      {lines.map((w) => (
        <div key={w.kind === "zone" ? w.position : w.kind} className="fabric-problem">
          <p className="fabric-warning">
            <TriangleAlert aria-hidden="true" />
            <span>{local(warningText(w))}</span>
          </p>
          {w.kind === "zone" && restore(w.position)}
          {w.kind === "width" && widest !== null && restore(widest)}
        </div>
      ))}
      {hidden > 0 && (
        <p className="fabric-hint">
          Y {hidden} {hidden === 1 ? "aviso" : "avisos"} más en esta {noun}.
        </p>
      )}
      {warnings.length === 0 && <p className="fabric-flat">✓ Plana (estimado)</p>}
      <div className="fabric-buttons">
        {!restorable &&
          flat?.ok &&
          flat.fabric !== fabric &&
          flat.fabric.rounds !== fabric.rounds && (
            <Button size="sm" onClick={() => apply(flatten(fabric, index), { ask: true })}>
              Dejar plana
            </Button>
          )}
        {!restorable && others.length > 0 && !last && (
          <Button variant="outline" size="sm" onClick={onAdjust}>
            Ajustar desde aquí hacia afuera
          </Button>
        )}
      </div>

      {position !== null && (
        <p className="fabric-motif">
          Punto {position + 1}: {STITCHES[stitch!].name}
        </p>
      )}
      <fieldset className="fabric-choices">
        <legend className="label-xs">Cambiar en</legend>
        {(
          [
            ["round", `Toda la ${noun}`],
            ["repeat", "Cada repetición"],
            ["one", "Solo uno"],
          ] as const
        ).map(([id, name]) => (
          <label key={id}>
            <input
              type="radio"
              name="fabric-scope"
              checked={reach === id}
              disabled={position === null && id !== "round"}
              onChange={() => setScope(id)}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <StitchPicker
        value={value}
        onPick={(s) => apply(changeStitch(fabric, index, position ?? 0, s, reach))}
      />

      <div>
        <span className="label-xs">Motivo que se repite</span>
        <ol className="fabric-slots" aria-label="Motivo">
          {motif.map((s, i) => {
            const what = `el punto ${i + 1}: ${STITCHES[s].name}`;
            return (
              <li key={i}>
                <span>{STITCHES[s].name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Mover antes ${what}`}
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowLeft />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Mover después ${what}`}
                  disabled={i === motif.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowRight />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar ${what}`}
                  onClick={() =>
                    apply(
                      setMotif(
                        fabric,
                        index,
                        motif.filter((_, at) => at !== i),
                      ),
                    )
                  }
                >
                  <X />
                </Button>
              </li>
            );
          })}
        </ol>
        <div className="fabric-add">
          <Field label="Agregar al motivo">
            <NativeSelect value={extra} onChange={setExtra} options={STITCH_OPTIONS} />
          </Field>
          <Button
            variant="outline"
            size="sm"
            onClick={() => apply(setMotif(fabric, index, [...motif, extra]))}
          >
            <Plus />
            Agregar punto
          </Button>
        </div>
      </div>

      <div className="fabric-buttons">
        <Button variant="outline" size="sm" onClick={onDuplicate}>
          <Copy />
          Duplicar {noun}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            apply(deleteRound(fabric, index), { done: `Se eliminó la ${noun} ${index + 1}` })
          }
        >
          <Trash2 />
          Eliminar {noun}
        </Button>
      </div>
    </>
  );
}

/** Se aplica al salir o con Entrar: a medio escribir, «2» borraría los cambios de «25». */
function RepeatsField({ value, onCommit }: { value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    setDraft(null);
    const n = Number(draft);
    if (draft?.trim() && Number.isInteger(n) && n !== value) onCommit(n);
  };
  return (
    <div className="fabric-repeats">
      <Button
        variant="outline"
        size="icon"
        aria-label="Quitar una repetición"
        disabled={value <= 1}
        onClick={() => onCommit(value - 1)}
      >
        <Minus />
      </Button>
      <input
        type="number"
        className="field"
        id="fabric-repeats"
        min={1}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(null);
        }}
      />
      <label htmlFor="fabric-repeats">Repeticiones</label>
      <Button
        variant="outline"
        size="icon"
        aria-label="Agregar una repetición"
        onClick={() => onCommit(value + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}
