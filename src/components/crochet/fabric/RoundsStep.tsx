import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Sheet } from "@/components/crochet/shell/Sheet";
import { useSheet } from "@/components/crochet/shell/useSheet";
import { usePhone } from "@/hooks/use-phone";
import { STITCHES } from "@/lib/crochet/fabric/catalogue";
import type { Fabric, Round, StitchId } from "@/lib/crochet/fabric/types";
import { localText, warningText } from "@/lib/crochet/fabric/warnings";
import { FabricCanvas } from "./FabricCanvas";
import { RoundList } from "./RoundList";
import { StitchPicker } from "./StitchPicker";
import type { RoundEditor, Scope } from "./useRoundEditor";

const TABS = [
  ["stitch", "Punto"],
  ["motif", "Motivo"],
  ["repeats", "Repeticiones"],
] as const;
type Tab = (typeof TABS)[number][0];

/** Avisos de zona que se escriben enteros en el escritorio; el resto se cuenta. */
const MAX_ZONES = 3;

/**
 * El paso «Vueltas»: el dibujo y los controles de la vuelta elegida. En el celular van debajo,
 * repartidos en pestañas; en el escritorio, en el panel lateral y todos a la vista.
 */
export function RoundsStep({
  editor,
  fabric,
  follow,
}: {
  editor: RoundEditor;
  fabric: Fabric;
  follow?: boolean;
}) {
  const { index, round, choose } = editor;
  const [tab, setTab] = useState<Tab>("stitch");
  const sheet = useSheet("vueltas");
  const phone = usePhone();
  const last = fabric.rounds.length - 1;

  // Aquí siempre hay una vuelta elegida: sin ella no hay qué editar.
  useEffect(() => {
    if (index < 0) choose(last);
  }, [index, last, choose]);

  const canvas = (
    <div className="rounds-canvas">
      <FabricCanvas
        fabric={fabric}
        expanded={editor.expanded}
        warnings={editor.warnings}
        selection={editor.selection}
        follow={follow ?? false}
        onSelect={(s) => (s ? choose(s.round, s.position) : choose(index))}
      />
    </div>
  );

  if (!phone)
    return (
      <div className="rounds-step rounds-wide">
        {canvas}
        <aside className="rounds-panel rounds-aside" aria-label="Cambiar la vuelta">
          <div className="rounds-scrollable">
            {round && (
              <>
                <RoundTitle editor={editor} />
                <section aria-label={`Lista de ${editor.shape === "circle" ? "vueltas" : "filas"}`}>
                  <RoundList editor={editor} onClose={() => {}} />
                </section>
                <section aria-label="Punto">
                  <h3>Punto</h3>
                  <StitchPane editor={editor} round={round} />
                </section>
                {/* Lo escrito o elegido a medias no pasa de una vuelta a otra. */}
                <section aria-label="Motivo">
                  <h3>Motivo</h3>
                  <MotifPane key={round.id} editor={editor} round={round} />
                </section>
                <section aria-label="Repeticiones">
                  <h3>Repeticiones</h3>
                  <RepeatsPane key={round.id} editor={editor} round={round} />
                </section>
              </>
            )}
          </div>
          <Notice editor={editor} />
        </aside>
      </div>
    );

  return (
    <div className="rounds-step">
      {canvas}
      <div className="rounds-panel">
        {round && (
          <>
            <RoundTitle editor={editor} onOpen={sheet.show} />
            <div className="rounds-tabs" role="tablist" aria-label="Qué cambiar">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="rounds-pane" role="tabpanel">
              {tab === "stitch" && <StitchPane editor={editor} round={round} />}
              {tab === "motif" && <MotifPane key={round.id} editor={editor} round={round} />}
              {tab === "repeats" && (
                <>
                  <RepeatsPane key={round.id} editor={editor} round={round} />
                  <div className="rounds-row">
                    <FlatButton editor={editor} />
                  </div>
                  <ZoneRestoreRow editor={editor} />
                </>
              )}
            </div>
          </>
        )}
        <Notice editor={editor} />
      </div>
      <Sheet title="Vueltas" open={sheet.open} onClose={() => sheet.close()}>
        <RoundList editor={editor} onClose={() => sheet.close()} />
      </Sheet>
    </div>
  );
}

/** Con `onOpen`, el nombre abre la lista y el aviso se resume; sin él, la lista ya está a la vista. */
function RoundTitle({ editor, onOpen }: { editor: RoundEditor; onOpen?: () => void }) {
  const { shape, index, rounds, warnings } = editor;
  const noun = shape === "circle" ? "Vuelta" : "Fila";
  const all = warnings[index] ?? [];
  const name = `${noun} ${index + 1} de ${rounds.length}`;
  return (
    <div className="rounds-title">
      <button
        type="button"
        className="rounds-arrow"
        aria-label={`${noun} anterior`}
        disabled={index <= 0}
        onClick={() => editor.choose(index - 1)}
      >
        ‹
      </button>
      <div>
        {onOpen ? (
          <button type="button" onClick={onOpen}>
            {name}
          </button>
        ) : (
          <h2>{name}</h2>
        )}
        {all.length === 0 ? (
          <small>✓ Plana (estimado)</small>
        ) : onOpen ? (
          <small className="bad">
            {localText(shape, warningText(all[0]!))}
            {all.length > 1 && ` y ${all.length - 1} más`}
          </small>
        ) : (
          <WarningLines editor={editor} />
        )}
      </div>
      <button
        type="button"
        className="rounds-arrow"
        aria-label={`${noun} siguiente`}
        disabled={index >= rounds.length - 1}
        onClick={() => editor.choose(index + 1)}
      >
        ›
      </button>
    </div>
  );
}

function zoneWarnings(editor: RoundEditor) {
  return (editor.warnings[editor.index] ?? []).filter((w) => w.kind === "zone");
}

function RestorePoint({ editor, at }: { editor: RoundEditor; at: number }) {
  return (
    <button type="button" className="primary" onClick={() => editor.restore(at)}>
      Volver al punto original (punto {at + 1})
    </button>
  );
}

function WarningLines({ editor }: { editor: RoundEditor }) {
  const { shape, index, warnings } = editor;
  const all = warnings[index] ?? [];
  const zones = zoneWarnings(editor);
  const hidden = zones.length - MAX_ZONES;
  return (
    <>
      {all
        .filter((w) => w.kind !== "zone")
        .map((w) => (
          <small key={w.kind} className="bad">
            {localText(shape, warningText(w))}
          </small>
        ))}
      {zones.slice(0, MAX_ZONES).map((w) => (
        <div key={w.position}>
          <small className="bad">{localText(shape, warningText(w))}</small>
          <div className="rounds-row">
            <RestorePoint editor={editor} at={w.position} />
          </div>
        </div>
      ))}
      {hidden > 0 && (
        <small className="bad">
          {localText(shape, `Y ${hidden} ${hidden === 1 ? "aviso" : "avisos"} más en esta vuelta.`)}
        </small>
      )}
    </>
  );
}

/**
 * «Dejar plana», o volver atrás cuando lo que ondula es un punto cambiado a mano.
 * En el escritorio, cada aviso de zona ya trae su propia vuelta atrás.
 */
function FlatButton({ editor }: { editor: RoundEditor }) {
  const phone = usePhone();
  const zone = zoneWarnings(editor)[0];
  if (zone && !editor.flattenable)
    return phone ? <RestorePoint editor={editor} at={zone.position} /> : null;
  if (editor.restorable)
    return (
      <button type="button" className="primary" onClick={() => editor.restore()}>
        Volver al punto original
      </button>
    );
  return (
    <button
      type="button"
      className="primary"
      disabled={!editor.flattenable}
      onClick={() => editor.flatten()}
    >
      Dejar plana
    </button>
  );
}

/** En el celular, cuando «Dejar plana» ocupa el botón, la vuelta atrás de la zona va aparte. */
function ZoneRestoreRow({ editor }: { editor: RoundEditor }) {
  const phone = usePhone();
  const zone = zoneWarnings(editor)[0];
  if (!phone || !zone || !editor.flattenable) return null;
  return (
    <div className="rounds-row rounds-restore">
      <RestorePoint editor={editor} at={zone.position} />
    </div>
  );
}

function StitchPane({ editor, round }: { editor: RoundEditor; round: Round }) {
  const { position, scope } = editor;
  const reach = position === null ? "round" : scope;
  const slot = round.motif[(position ?? 0) % round.motif.length];
  const uniform = round.motif.every((s) => s === round.motif[0]);
  const value =
    reach === "one"
      ? (round.changes[position!] ?? slot)
      : reach === "repeat"
        ? slot
        : uniform
          ? round.motif[0]
          : undefined;
  return (
    <>
      <div className="rounds-scroll">
        <StitchPicker value={value} onPick={(s) => editor.setStitch(s)} />
      </div>
      <div className="rounds-row">
        <label>
          En
          <select value={reach} onChange={(e) => editor.setScope(e.target.value as Scope)}>
            <option value="round">
              {editor.shape === "circle" ? "toda la vuelta" : "toda la fila"}
            </option>
            <option value="repeat" disabled={position === null}>
              cada repetición
            </option>
            <option value="one" disabled={position === null}>
              solo uno
            </option>
          </select>
        </label>
        <FlatButton editor={editor} />
      </div>
      <ZoneRestoreRow editor={editor} />
    </>
  );
}

function MotifPane({ editor, round }: { editor: RoundEditor; round: Round }) {
  const [chosen, setChosen] = useState(0);
  const [adding, setAdding] = useState(false);
  const motif = round.motif;
  const at = Math.min(chosen, motif.length - 1);

  function move(to: number) {
    const next = [...motif];
    const [item] = next.splice(at, 1);
    next.splice(to, 0, item!);
    editor.setMotif(next);
    setChosen(to);
  }

  function add(stitch: StitchId) {
    editor.setMotif([...motif, stitch]);
    setChosen(motif.length);
    setAdding(false);
  }

  if (adding)
    return (
      <>
        <div className="rounds-scroll">
          <StitchPicker onPick={add} />
        </div>
        <div className="rounds-row">
          <button type="button" onClick={() => setAdding(false)}>
            Cancelar
          </button>
        </div>
      </>
    );

  return (
    <>
      <div className="rounds-scroll rounds-chips">
        {motif.map((s, i) => (
          <button key={i} type="button" aria-pressed={i === at} onClick={() => setChosen(i)}>
            {i + 1}. {STITCHES[s].name}
          </button>
        ))}
        <button type="button" disabled={motif.length >= 24} onClick={() => setAdding(true)}>
          + Punto
        </button>
      </div>
      <div className="rounds-row">
        <button type="button" disabled={at === 0} onClick={() => move(at - 1)}>
          ← Mover
        </button>
        <button type="button" disabled={at === motif.length - 1} onClick={() => move(at + 1)}>
          Mover →
        </button>
        <button
          type="button"
          disabled={motif.length === 1}
          onClick={() => editor.setMotif(motif.filter((_, i) => i !== at))}
        >
          Quitar
        </button>
      </div>
    </>
  );
}

function RepeatsPane({ editor, round }: { editor: RoundEditor; round: Round }) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = round.repeats;

  function commit() {
    const n = Number(draft);
    if (draft?.trim() && Number.isInteger(n) && n !== value) editor.setRepeats(n);
    setDraft(null);
  }

  return (
    <div className="rounds-row rounds-repeats">
      <button
        type="button"
        aria-label="Quitar una repetición"
        disabled={value <= 1}
        onClick={() => editor.setRepeats(value - 1)}
      >
        −
      </button>
      <input
        aria-label="Repeticiones"
        inputMode="numeric"
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(null);
        }}
      />
      <button
        type="button"
        aria-label="Agregar una repetición"
        onClick={() => editor.setRepeats(value + 1)}
      >
        +
      </button>
    </div>
  );
}

/** Siempre ocupa su línea, para que los controles no salten cuando aparece un aviso. */
function Notice({ editor }: { editor: RoundEditor }) {
  const { notice } = editor;
  return (
    <div className="rounds-notice" role="status">
      {notice && (
        <>
          <p>{notice.text}</p>
          {notice.undo && (
            <button type="button" aria-label="Deshacer el último cambio" onClick={notice.undo}>
              Deshacer
            </button>
          )}
          <button type="button" aria-label="Cerrar el aviso" onClick={editor.dismiss}>
            <X size={18} />
          </button>
        </>
      )}
    </div>
  );
}
