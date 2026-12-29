import { useEffect, useState } from "react";
import { STITCHES } from "@/lib/crochet/fabric/catalogue";
import type { Fabric } from "@/lib/crochet/fabric/types";
import { NewFabric } from "./NewFabric";

/** El primer paso: crear el tejido o, si ya está empezado, ver con qué se empezó. */
export function StartStep({
  fabric,
  onCreate,
  onCreating,
}: {
  fabric: Fabric | null;
  onCreate(f: Fabric): Promise<void> | void;
  /** Avisa mientras el formulario de otro tejido tapa el que está abierto. */
  onCreating?(creating: boolean): void;
}) {
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    onCreating?.(creating);
    return () => {
      onCreating?.(false);
    };
  }, [creating, onCreating]);
  if (!fabric) return <NewFabric onCreate={onCreate} />;
  if (creating)
    return (
      <>
        <button type="button" className="start-back" onClick={() => setCreating(false)}>
          Volver al resumen
        </button>
        <NewFabric onCreate={onCreate} />
      </>
    );

  const circle = fabric.shape === "circle";
  const first = fabric.rounds[0]?.motif[0];
  const count = fabric.rounds.length;
  const noun = circle ? "vuelta" : "fila";
  return (
    <section className="start-summary">
      <h1>{fabric.name}</h1>
      <dl>
        <div>
          <dt>Forma</dt>
          <dd>{circle ? "Círculo" : "Rectángulo"}</dd>
        </div>
        {first && (
          <div>
            <dt>Punto</dt>
            <dd>{STITCHES[first].name}</dd>
          </div>
        )}
        <div>
          <dt>Tamaño</dt>
          <dd>
            {count} {count === 1 ? noun : `${noun}s`}
          </dd>
        </div>
        {!circle && (
          <div>
            <dt>Ancho</dt>
            <dd>{fabric.foundation} cadenas</dd>
          </div>
        )}
      </dl>
      <button type="button" onClick={() => setCreating(true)}>
        Crear otro tejido
      </button>
    </section>
  );
}
