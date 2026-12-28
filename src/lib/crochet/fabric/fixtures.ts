// Ayudas de prueba: el código del producto no las importa.
import type { Fabric, StitchId } from "./types";

type RoundSpec = [StitchId[], number]; // motivo, repeticiones

function build(shape: Fabric["shape"], foundation: number, specs: RoundSpec[]): Fabric {
  return {
    kind: "tejido",
    version: 1,
    name: "Prueba",
    shape,
    color: "#aa3355",
    gaugeCm: 0.5,
    stitchHeight: 100,
    foundation,
    rounds: specs.map(([motif, repeats], i) => ({
      id: `v${i + 1}`,
      motif: [...motif],
      repeats,
      changes: {},
    })),
    progress: { mode: "round", round: 0, done: 0 },
  };
}

export function circle(...rounds: RoundSpec[]): Fabric {
  return build("circle", 0, rounds);
}

export function rect(foundation: number, ...rounds: RoundSpec[]): Fabric {
  return build("rectangle", foundation, rounds);
}

/** El tapete de ejemplo de 11 vueltas. */
export const DOILY: RoundSpec[] = [
  [["alto"], 12],
  [["alto", "cadena"], 12],
  [["alto"], 36],
  [["abanico"], 9],
  [["bajo"], 54],
  [["alto", "cadena", "cadena"], 22],
  [["pina", "cadena", "alto", "cadena"], 17],
  [["bajo"], 84],
  [["v"], 32],
  [["abanico"], 20],
  [["picot", "bajo", "bajo"], 36],
];
