import type { Utterance } from "./listener";

/** Compares sounds with the user's own samples, so any language or noise will do. */

export type Command = "next" | "previous";
export const COMMANDS: Command[] = ["next", "previous"];

export type Problem = { kind: "alike" } | { kind: "uneven"; command: Command };

export interface Model {
  samples: Record<Command, Utterance[]>;
  /** Farthest a sound can be from each command and still count. */
  limits: Record<Command, number>;
  problems: Problem[];
}

export interface Recognition {
  command: Command | null;
  /** Distance to each command divided by its limit: under 1 is close enough. */
  scores: Record<Command, number>;
}

const SLACK = 1.5;
/** The winner has to be clearly closer than the other command. */
const CLEARLY = 0.85;
const UNEVEN = 1.8;

/** Dynamic time warping: the average difference once both sounds are stretched to line up. */
function distance(a: Utterance, b: Utterance): number {
  const [n, m] = [a.length, b.length];
  if (Math.max(n, m) > 2 * Math.min(n, m)) return Infinity;
  const band = Math.max(8, Math.round(0.2 * Math.max(n, m)));
  let above = new Float64Array(m + 1).fill(Infinity);
  above[0] = 0;
  for (let i = 1; i <= n; i++) {
    const row = new Float64Array(m + 1).fill(Infinity);
    const centre = Math.round((i * m) / n);
    const va = a[i - 1]!;
    for (let j = Math.max(1, centre - band); j <= Math.min(m, centre + band); j++) {
      const vb = b[j - 1]!;
      let sum = 0;
      for (let k = 0; k < va.length; k++) sum += (va[k]! - vb[k]!) ** 2;
      const cost = Math.sqrt(sum);
      row[j] = Math.min(above[j - 1]! + 2 * cost, above[j]! + cost, row[j - 1]! + cost);
    }
    above = row;
  }
  return above[m]! / (n + m);
}

/** One lucky sample is not enough: average the two closest. */
function toSamples(sound: Utterance, samples: Utterance[]): number {
  const [first = Infinity, second = first] = samples
    .map((s) => distance(sound, s))
    .sort((a, b) => a - b);
  return (first + second) / 2;
}

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

export function train(samples: Record<Command, Utterance[]>): Model {
  const problems: Problem[] = [];
  const typical = { next: 0, previous: 0 };
  for (const command of COMMANDS) {
    const own = samples[command];
    const spread = own.map((s, i) => toSamples(s, own.filter((_, j) => j !== i)));
    typical[command] = median(spread);
    if (Math.max(...spread) > UNEVEN * typical[command]) problems.push({ kind: "uneven", command });
  }
  const across = median([
    ...samples.next.map((s) => toSamples(s, samples.previous)),
    ...samples.previous.map((s) => toSamples(s, samples.next)),
  ]);
  if (Math.max(typical.next, typical.previous) > CLEARLY * across) problems.push({ kind: "alike" });
  return {
    samples,
    limits: { next: typical.next * SLACK, previous: typical.previous * SLACK },
    problems,
  };
}

/** When in doubt, no command: a missed step is cheaper than a wrong one. */
export function recognise(model: Model, sound: Utterance): Recognition {
  const far = {
    next: toSamples(sound, model.samples.next),
    previous: toSamples(sound, model.samples.previous),
  };
  const scores = {
    next: far.next / model.limits.next,
    previous: far.previous / model.limits.previous,
  };
  const best: Command = far.next <= far.previous ? "next" : "previous";
  const other: Command = best === "next" ? "previous" : "next";
  const sure = scores[best] < 1 && far[best] < CLEARLY * far[other];
  return { command: sure ? best : null, scores };
}
