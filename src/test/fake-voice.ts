/** Rough synthetic speech: harmonics shaped by two moving formants, with hiss and pauses. */
type Sound = { ms: number; formants?: [number, number]; hiss?: boolean };

const WORDS = {
  siguiente: [
    { ms: 90, hiss: true },
    { ms: 110, formants: [300, 2300] },
    { ms: 160, formants: [480, 1900] },
    { ms: 70 },
    { ms: 130, formants: [500, 1850] },
  ],
  anterior: [
    { ms: 130, formants: [750, 1300] },
    { ms: 50 },
    { ms: 130, formants: [480, 1900] },
    { ms: 90, formants: [300, 2300] },
    { ms: 170, formants: [480, 900] },
  ],
  mundo: [
    { ms: 150, formants: [320, 700] },
    { ms: 100, formants: [280, 1100] },
    { ms: 230, formants: [420, 800] },
  ],
} satisfies Record<string, Sound[]>;

export type FakeWord = keyof typeof WORDS;

function noise(seed: number) {
  let state = seed + 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state / 2147483647) * 2 - 1;
  };
}

export function hush(ms: number, rate = 16000, level = 0.0005, seed = 7): Float32Array {
  const random = noise(seed);
  return Float32Array.from({ length: Math.round((ms * rate) / 1000) }, () => random() * level);
}

export function say(
  word: FakeWord,
  { rate = 16000, tempo = 1, pitch = 130, gain = 0.2, seed = 1 } = {},
): Float32Array {
  const random = noise(seed);
  const out: number[] = [];
  let phase = 0;
  for (const sound of WORDS[word] as Sound[]) {
    const length = Math.round((sound.ms * rate) / 1000 / tempo);
    for (let i = 0; i < length; i++) {
      const edge = Math.min(1, i / (rate * 0.01), (length - i) / (rate * 0.01));
      let value = random() * 0.002;
      phase += pitch / rate;
      if (sound.hiss) value += random() * 0.25;
      if (sound.formants) {
        for (let h = 1; h * pitch < 4000; h++) {
          const shape = sound.formants.reduce(
            (sum, f) => sum + 1 / (1 + ((h * pitch - f) / 110) ** 2),
            0.01,
          );
          value += Math.sin(2 * Math.PI * h * phase) * shape * 0.4;
        }
      }
      out.push(value * edge * gain);
    }
  }
  return Float32Array.from(out);
}

export function join(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
