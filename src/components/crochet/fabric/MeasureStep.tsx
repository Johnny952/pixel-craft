import { NumberField } from "@/components/crochet/ui";
import type { FabricUpdater } from "@/hooks/use-fabric";
import { finishedSize } from "@/lib/crochet/fabric/layout";
import type { ExpandedRound } from "@/lib/crochet/fabric/expand";
import type { Fabric } from "@/lib/crochet/fabric/types";
import type { Warning } from "@/lib/crochet/fabric/warnings";
import { FabricCanvas } from "./FabricCanvas";

/** Aquí no se marcan avisos: solo cambian el color y el tamaño. */
const NO_WARNINGS: Warning[][] = [];

/** El paso «Color y medida»: el dibujo y, al lado o debajo, el hilo y lo que mide al terminar. */
export function MeasureStep({
  fabric,
  expanded,
  design,
}: {
  fabric: Fabric;
  expanded: ExpandedRound[];
  design: FabricUpdater;
}) {
  return (
    <div className="measure-step">
      <div className="rounds-canvas">
        <FabricCanvas fabric={fabric} expanded={expanded} warnings={NO_WARNINGS} />
      </div>
      <div className="measure-panel">
        <label>
          Color
          <input
            type="color"
            className="field"
            value={fabric.color}
            onChange={(e) => {
              const color = e.target.value;
              design((f) => ({ ...f, color }));
            }}
          />
        </label>
        <p>
          Medida final
          <output aria-label="Medida final">{finishedSize(fabric, expanded)}</output>
        </p>
        <label>
          Ancho del punto (cm)
          <NumberField
            value={fabric.gaugeCm}
            min={0.1}
            max={5}
            decimals
            onChange={(gaugeCm) => design((f) => ({ ...f, gaugeCm }))}
          />
        </label>
        <label>
          Alto de tu punto (%)
          <NumberField
            value={fabric.stitchHeight}
            min={80}
            max={125}
            onChange={(stitchHeight) => design((f) => ({ ...f, stitchHeight }))}
          />
        </label>
        <small>100 es lo habitual. Súbelo si tejes suelto.</small>
      </div>
    </div>
  );
}
