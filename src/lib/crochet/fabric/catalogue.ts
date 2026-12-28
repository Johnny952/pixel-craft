import type { StitchId } from "./types";

export type StitchInfo = {
  name: string;
  plural: string;
  synonyms: string[];
  width: number; // en puntos bajos
  anchored: boolean; // se clava en la vuelta anterior
  leaves: StitchId[]; // lo que recibe la vuelta siguiente
  height: number; // en anchos de punto bajo
  startChains: number; // cadenas para subir
};

/** Alto de un punto que, tejido en círculo, pide estos aumentos por vuelta. */
const height = (increases: number) => increases / (2 * Math.PI);

export const STITCHES: Record<StitchId, StitchInfo> = {
  cadena: {
    name: "cadena",
    plural: "cadenas",
    synonyms: ["cadeneta"],
    width: 1,
    anchored: false,
    leaves: ["cadena"],
    height: 0.35,
    startChains: 0,
  },
  raso: {
    name: "raso",
    plural: "rasos",
    synonyms: ["deslizado", "enano"],
    width: 1,
    anchored: true,
    leaves: ["raso"],
    height: 0.3,
    startChains: 0,
  },
  bajo: {
    name: "bajo",
    plural: "bajos",
    synonyms: ["medio punto"],
    width: 1,
    anchored: true,
    leaves: ["bajo"],
    height: height(6),
    startChains: 1,
  },
  medio: {
    name: "medio alto",
    plural: "medios altos",
    synonyms: ["media vareta"],
    width: 1,
    anchored: true,
    leaves: ["medio"],
    height: height(8),
    startChains: 2,
  },
  alto: {
    name: "alto",
    plural: "altos",
    synonyms: ["vareta"],
    width: 1,
    anchored: true,
    leaves: ["alto"],
    height: height(12),
    startChains: 3,
  },
  doble: {
    name: "alto doble",
    plural: "altos dobles",
    synonyms: [],
    width: 1,
    anchored: true,
    leaves: ["doble"],
    height: height(18),
    startChains: 4,
  },
  v: {
    name: "punto V",
    plural: "puntos V",
    synonyms: [],
    width: 3,
    anchored: true,
    leaves: ["alto", "cadena", "alto"],
    height: height(12),
    startChains: 3,
  },
  abanico: {
    name: "abanico",
    plural: "abanicos",
    synonyms: [],
    width: 5,
    anchored: true,
    leaves: ["alto", "alto", "alto", "alto", "alto"],
    height: height(12),
    startChains: 3,
  },
  picot: {
    name: "bajo con picot",
    plural: "bajos con picot",
    synonyms: [],
    width: 1,
    anchored: true,
    leaves: ["picot"],
    height: height(6),
    startChains: 1,
  },
  // Los anchos del puff y de la piña son estimaciones.
  puff: {
    name: "puff",
    plural: "puffs",
    synonyms: [],
    width: 1.5,
    anchored: true,
    leaves: ["puff"],
    height: height(12),
    startChains: 3,
  },
  pina: {
    name: "piña",
    plural: "piñas",
    synonyms: ["popcorn"],
    width: 1.7,
    anchored: true,
    leaves: ["pina"],
    height: height(12),
    startChains: 3,
  },
};

export const STITCH_IDS = Object.keys(STITCHES) as StitchId[];
