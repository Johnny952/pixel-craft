import { useEffect, useRef, useState } from "react";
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
import { motifText } from "@/lib/crochet/fabric/steps";
import type { Fabric, StitchId } from "@/lib/crochet/fabric/types";
import { localText, warningText } from "@/lib/crochet/fabric/warnings";
import { Field, NativeSelect, NumberField } from "../ui";
import { FabricCanvas } from "./FabricCanvas";
import { StitchPicker } from "./StitchPicker";
import { useRoundEditor, type RoundEditor, type Scope } from "./useRoundEditor";

type Side = "top" | "bottom";

const MAX_ZONES = 3;
const STITCH_OPTIONS = STITCH_IDS.map((id) => ({ value: id, label: STITCHES[id].name }));

/** Los campos con texto propio tienen su propio deshacer. */
function editsText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === "TEXTAREA") return true;
  return target instanceof HTMLInputElement && !["color", "range", "radio"].includes(target.type);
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
  const [side, setSide] = useState<Side>("bottom");
  const usedAt = useRef(0);
  const [extra, setExtra] = useState<StitchId>("cadena");

  const { shape, stitchHeight, rounds } = fabric;
  const circle = shape === "circle";
  const noun = circle ? "vuelta" : "fila";
  const Noun = circle ? "Vuelta" : "Fila";
  // Las dos palabras son femeninas: basta con cambiar una por otra.
  const local = (text: string) => localText(fabric.shape, text);

  const editor = useRoundEditor({
    fabric,
    design,
    undo,
    onNotice: () => setSide(usedAt.current > window.innerHeight / 2 ? "top" : "bottom"),
  });
  const { expanded, warnings, index, round, selection, notice, choose } = editor;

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

  return (
    <div className="fabric-grid">
      <div role="status" className="fabric-status" data-side={side}>
        {notice && (
          <p className="fabric-notice">
            <span>{notice.text}</span>
            {notice.undo && (
              <Button
                variant="outline"
                size="sm"
                aria-label="Deshacer el último cambio"
                onClick={notice.undo}
              >
                Deshacer
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cerrar el aviso"
              onClick={editor.dismiss}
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
          onSelect={(s) => (s ? choose(s.round, s.position) : choose(-1))}
        />
      </div>

      <div className="fabric-side">
        <section className="studio-sidebar fabric-panel" aria-label="Cambiar el tejido">
          {round ? (
            <RoundPanel
              // Lo escrito a medias no pasa de una vuelta a otra.
              key={round.id}
              {...{ editor, fabric, round, noun, Noun, local }}
              extra={extra}
              setExtra={setExtra}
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
                    onClick={() => choose(i)}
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
          <Button variant="outline" size="sm" onClick={editor.addRound}>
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
  editor,
  fabric,
  round,
  noun,
  Noun,
  local,
  extra,
  setExtra,
}: {
  editor: RoundEditor;
  fabric: Fabric;
  round: NonNullable<RoundEditor["round"]>;
  noun: string;
  Noun: string;
  local(text: string): string;
  extra: StitchId;
  setExtra(s: StitchId): void;
}) {
  const { index, position, scope: reach, widest, restorable } = editor;
  const warnings = editor.warnings[index]!;
  const { motif, repeats, changes } = round;
  const slot = position === null ? undefined : motif[position % motif.length];
  const stitch = position === null ? undefined : (changes[position] ?? slot);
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
    editor.setMotif(next);
  };
  const restore = (at: number) => (
    <Button
      variant="outline"
      size="sm"
      aria-label={`Volver al punto original (punto ${at + 1})`}
      onClick={() => editor.restore(at)}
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
      <RepeatsField value={repeats} onCommit={editor.setRepeats} />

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
        {editor.flattenable && (
          <Button size="sm" onClick={editor.flatten}>
            Dejar plana
          </Button>
        )}
        {!restorable && others.length > 0 && !last && (
          <Button variant="outline" size="sm" onClick={editor.adjust}>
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
              onChange={() => editor.setScope(id)}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <StitchPicker value={value} onPick={editor.setStitch} />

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
                  onClick={() => editor.setMotif(motif.filter((_, at) => at !== i))}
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
          <Button variant="outline" size="sm" onClick={() => editor.setMotif([...motif, extra])}>
            <Plus />
            Agregar punto
          </Button>
        </div>
      </div>

      <div className="fabric-buttons">
        <Button variant="outline" size="sm" onClick={editor.duplicateRound}>
          <Copy />
          Duplicar {noun}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          // Aquí se queda sin elegir; al deshacer, vuelve elegida.
          onClick={() => editor.deleteRound({ stay: true })}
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
