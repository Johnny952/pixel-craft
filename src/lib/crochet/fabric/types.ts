import type { LineNotes } from "../types";

export type StitchId =
  | "cadena"
  | "raso"
  | "bajo"
  | "medio"
  | "alto"
  | "doble"
  | "v"
  | "abanico"
  | "picot"
  | "puff"
  | "pina";

/** La clave de `changes` es la posición en la vuelta, desde 0, en el orden en que se teje. */
export type Round = {
  id: string;
  motif: StitchId[];
  repeats: number;
  changes: Record<string, StitchId>;
};

export type StepMode = "round" | "group" | "stitch";

/** `done`: pasos mínimos ya hechos en `round`. Terminado = `round === rounds.length`, `done === 0`. */
export type FabricProgress = { mode: StepMode; round: number; done: number };

export type Fabric = {
  kind: "tejido";
  version: 1;
  name: string;
  shape: "circle" | "rectangle";
  color: string;
  gaugeCm: number; // ancho de un punto bajo; 0.5 de inicio
  stitchHeight: number; // «Alto de tu punto», 80–125; 100 de inicio
  foundation: number; // cadenas de base; solo se usa en rectángulos
  rounds: Round[];
  progress: FabricProgress;
  lineNotes?: LineNotes | undefined;
  workedSeconds?: number | undefined;
};
