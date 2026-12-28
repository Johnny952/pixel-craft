import { createAnalyser, describe, HOP_MS, type Features, type Frame } from "./features";

export type Utterance = Features;

const frames = (ms: number) => Math.round(ms / HOP_MS);

/**
 * The room is the middle loudness of the last seconds. A television is part of
 * it, pauses and all; a command is too short to move it.
 */
const ROOM = frames(5000);
const ROOM_SHARE = 0.5;
const WARM_UP = frames(400);
const START_ABOVE_DB = 10;
const STAY_ABOVE_DB = 7;
/** Below this it is not someone talking to the phone, however quiet the room is. */
const QUIETEST_DB = -60;
const START_AFTER = frames(30);
const END_AFTER = frames(300);
const MARGIN = frames(60);
const SHORTEST = frames(150);
const LONGEST = frames(1800);

export interface Listener {
  push: (samples: Float32Array) => void;
  /** Loudness now and what the room usually sounds like, in dB. */
  level: () => { db: number; room: number };
}

/** Cuts a stream of sound into utterances the length of a command. */
export function createListener(rate: number, onUtterance: (u: Utterance) => void): Listener {
  const { window, hop, analyse } = createAnalyser(rate);
  let pending = new Float32Array(0);
  const loudness: number[] = [];
  const recent: Frame[] = [];
  let take: Frame[] | null = null;
  let tooLong = false;
  let loud = 0;
  let quiet = 0;
  let now = { db: -120, room: -120 };

  const hear = (frame: Frame) => {
    loudness.push(frame.db);
    if (loudness.length > ROOM) loudness.shift();
    const sorted = [...loudness].sort((a, b) => a - b);
    const room = sorted[Math.floor(sorted.length * ROOM_SHARE)]!;
    now = { db: frame.db, room };

    if (!take) {
      recent.push(frame);
      if (recent.length > MARGIN + START_AFTER) recent.shift();
      const above = frame.db > Math.max(room + START_ABOVE_DB, QUIETEST_DB);
      loud = above && loudness.length > WARM_UP ? loud + 1 : 0;
      if (loud < START_AFTER) return;
      take = recent.splice(0);
      tooLong = false;
      quiet = 0;
      return;
    }

    if (!tooLong) take.push(frame);
    quiet = frame.db > Math.max(room + STAY_ABOVE_DB, QUIETEST_DB) ? 0 : quiet + 1;
    if (take.length > LONGEST + END_AFTER) tooLong = true;
    if (quiet < END_AFTER) return;
    const word = take.slice(0, take.length - quiet + MARGIN);
    take = null;
    loud = 0;
    const length = word.length - 2 * MARGIN;
    if (!tooLong && length >= SHORTEST && length <= LONGEST) onUtterance(describe(word));
  };

  return {
    push(samples) {
      const all = new Float32Array(pending.length + samples.length);
      all.set(pending);
      all.set(samples, pending.length);
      let at = 0;
      for (; at + window <= all.length; at += hop) hear(analyse(all.subarray(at, at + window)));
      pending = all.slice(at);
    },
    level: () => now,
  };
}
