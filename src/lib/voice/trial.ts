import type { Command, Recognition } from "./recognise";

export type Noise = "quiet" | "tv";

export interface CommandTrial {
  kind: "commands";
  noise: Noise;
  prompts: { asked: Command; heard: Recognition[] }[];
}

/** Time listening while nobody gives a command: whatever is recognised is a mistake. */
export interface IdleTrial {
  kind: "idle";
  noise: Noise;
  seconds: number;
  heard: Recognition[];
}

export type Trial = CommandTrial | IdleTrial;

export interface CommandSummary {
  asked: number;
  right: number;
  wrong: number;
  missed: number;
  /** Extra steps after the first one of a prompt. */
  repeated: number;
}

export interface IdleSummary {
  false: number;
  sounds: number;
  perHour: number | null;
}

export function summarise(trial: CommandTrial): CommandSummary;
export function summarise(trial: IdleTrial): IdleSummary;
export function summarise(trial: Trial): CommandSummary | IdleSummary {
  if (trial.kind === "idle") {
    const mistakes = trial.heard.filter((h) => h.command).length;
    return {
      false: mistakes,
      sounds: trial.heard.length,
      perHour: trial.seconds > 0 ? (mistakes * 3600) / trial.seconds : null,
    };
  }
  const summary = { asked: trial.prompts.length, right: 0, wrong: 0, missed: 0, repeated: 0 };
  for (const { asked, heard } of trial.prompts) {
    const [first, ...rest] = heard.filter((h) => h.command);
    if (!first) summary.missed++;
    else if (first.command === asked) summary.right++;
    else summary.wrong++;
    summary.repeated += rest.length;
  }
  return summary;
}

/** The same number of each command, in an order that cannot be anticipated. */
export function shuffledPrompts(each: number, random: () => number = Math.random): Command[] {
  const prompts: Command[] = Array.from({ length: each * 2 }, (_, i) =>
    i < each ? "next" : "previous",
  );
  for (let i = prompts.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [prompts[i], prompts[j]] = [prompts[j]!, prompts[i]!];
  }
  return prompts;
}
