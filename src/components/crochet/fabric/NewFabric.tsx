import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { newFabric, sampleDoily } from "@/lib/crochet/fabric/edit";
import { MAX_ROUNDS } from "@/lib/crochet/fabric/limits";
import type { Fabric, StitchId } from "@/lib/crochet/fabric/types";
import { Field, NumberField } from "../ui";
import { StitchPicker } from "./StitchPicker";

const MAX_FOUNDATION = 1000;
const SHAPES: { id: Fabric["shape"]; name: string }[] = [
  { id: "circle", name: "Círculo" },
  { id: "rectangle", name: "Rectángulo" },
];

export function NewFabric({ onCreate }: { onCreate: (f: Fabric) => void }) {
  const [shape, setShape] = useState<Fabric["shape"]>("circle");
  const [stitch, setStitch] = useState<StitchId>("alto");
  const [rounds, setRounds] = useState(6);
  const [foundation, setFoundation] = useState(30);
  const fabric = useMemo(
    () => newFabric({ shape, stitch, rounds, foundation }),
    [shape, stitch, rounds, foundation],
  );
  const noun = shape === "circle" ? "vueltas" : "filas";
  const made = fabric.rounds.length;

  return (
    <section className="new-fabric" aria-labelledby="new-fabric-title">
      <h1 id="new-fabric-title">Empieza un tejido</h1>
      <p>Elige una base que quede plana. Después podrás cambiar cada vuelta y cada punto.</p>
      <fieldset className="fabric-choices">
        <legend className="label-xs">Forma</legend>
        {SHAPES.map(({ id, name }) => (
          <label key={id}>
            <input
              type="radio"
              name="fabric-shape"
              checked={shape === id}
              onChange={() => setShape(id)}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <div>
        <span className="label-xs">Punto</span>
        <StitchPicker value={stitch} onPick={setStitch} anchoredOnly />
      </div>
      <div className="fabric-fields">
        <Field label={shape === "circle" ? "Vueltas" : "Filas"}>
          <NumberField value={rounds} max={MAX_ROUNDS} onChange={setRounds} />
        </Field>
        {shape === "rectangle" && (
          <Field label="Ancho (en cadenas)">
            <NumberField value={foundation} max={MAX_FOUNDATION} onChange={setFoundation} />
          </Field>
        )}
      </div>
      {made < rounds && (
        <p role="status">
          Solo caben {made} {noun}: un tejido puede tener hasta 10.000 puntos.
        </p>
      )}
      <div className="fabric-buttons">
        <Button onClick={() => onCreate(fabric)}>Crear tejido</Button>
        <Button variant="outline" onClick={() => onCreate(sampleDoily())}>
          Abrir el tapete de ejemplo
        </Button>
      </div>
    </section>
  );
}
