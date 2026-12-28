/** Turns sound into the numbers the recogniser compares: 25 ms windows, one every 10 ms. */

export const HOP_MS = 10;
const WINDOW_MS = 25;
const BANDS = 26;
const LOWEST_HZ = 100;
/** Telephone-grade microphones still reach this, and every sample rate in use covers it. */
const HIGHEST_HZ = 7000;
const COEFFICIENTS = 12;
/** Anything 40 dB below the loudest band is room noise, not voice. */
const RANGE = Math.log(10 ** 4);

export interface Frame {
  /** Loudness in dB, where 0 is the loudest a microphone can record. */
  db: number;
  /** Natural log of the energy in each band. */
  bands: number[];
}

/** One vector per 10 ms: timbre, relative loudness and how both are changing. */
export type Features = number[][];

const toMel = (hz: number) => 2595 * Math.log10(1 + hz / 700);
const toHz = (mel: number) => 700 * (10 ** (mel / 2595) - 1);

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const cos = Math.cos((-2 * Math.PI * k) / size);
      const sin = Math.sin((-2 * Math.PI * k) / size);
      for (let i = k; i < n; i += size) {
        const j = i + half;
        const tr = re[j]! * cos - im[j]! * sin;
        const ti = re[j]! * sin + im[j]! * cos;
        re[j] = re[i]! - tr;
        im[j] = im[i]! - ti;
        re[i] = re[i]! + tr;
        im[i] = im[i]! + ti;
      }
    }
  }
}

export interface Analyser {
  window: number;
  hop: number;
  analyse: (samples: Float32Array) => Frame;
}

export function createAnalyser(rate: number): Analyser {
  const window = Math.round((rate * WINDOW_MS) / 1000);
  const hop = Math.round((rate * HOP_MS) / 1000);
  const size = 2 ** Math.ceil(Math.log2(window));
  const taper = Float64Array.from(
    { length: window },
    (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (window - 1)),
  );

  const low = toMel(LOWEST_HZ);
  const high = toMel(Math.min(HIGHEST_HZ, rate / 2));
  const edges = Array.from(
    { length: BANDS + 2 },
    (_, i) => (toHz(low + ((high - low) * i) / (BANDS + 1)) * size) / rate,
  );
  const filters = Array.from({ length: BANDS }, (_, b) => {
    const [from, peak, to] = [edges[b]!, edges[b + 1]!, edges[b + 2]!];
    const weights: { bin: number; weight: number }[] = [];
    for (let bin = Math.ceil(from); bin <= Math.floor(to); bin++) {
      const weight = bin < peak ? (bin - from) / (peak - from) : (to - bin) / (to - peak);
      if (weight > 0) weights.push({ bin, weight });
    }
    return weights;
  });

  return {
    window,
    hop,
    analyse(samples) {
      const re = new Float64Array(size);
      const im = new Float64Array(size);
      let mean = 0;
      for (let i = 0; i < window; i++) mean += samples[i]! / window;
      let power = 0;
      for (let i = 0; i < window; i++) {
        const value = samples[i]! - mean;
        power += (value * value) / window;
        re[i] = value * taper[i]!;
      }
      fft(re, im);
      const bands = filters.map((weights) => {
        let sum = 0;
        for (const { bin, weight } of weights) sum += weight * (re[bin]! ** 2 + im[bin]! ** 2);
        return Math.log(sum + 1e-12);
      });
      return { db: 10 * Math.log10(power + 1e-12), bands };
    },
  };
}

/** Removes what changes between takes of the same word: volume, microphone and room. */
export function describe(frames: Frame[]): Features {
  const loudest = Math.max(...frames.flatMap((f) => f.bands));
  const peak = Math.max(...frames.map((f) => f.db));
  const still = frames.map(({ db, bands }) => {
    const clean = bands.map((b) => Math.max(b, loudest - RANGE));
    const vector: number[] = [];
    for (let c = 1; c <= COEFFICIENTS; c++) {
      let sum = 0;
      clean.forEach((b, i) => (sum += b * Math.cos((Math.PI * c * (i + 0.5)) / BANDS)));
      // Higher coefficients are smaller but tell vowels apart just as well.
      const lift = 1 + (COEFFICIENTS / 2) * Math.sin((Math.PI * c) / COEFFICIENTS);
      vector.push((sum * Math.sqrt(2 / BANDS) * lift) / 4);
    }
    vector.push(Math.max(db - peak, -40) / 8);
    return vector;
  });
  const width = COEFFICIENTS + 1;
  const mean = Array.from(
    { length: width },
    (_, k) => still.reduce((sum, v) => sum + v[k]!, 0) / still.length,
  );
  const at = (i: number) => still[Math.min(still.length - 1, Math.max(0, i))]!;
  return still.map((v, i) => [
    ...v.map((value, k) => value - mean[k]!),
    ...v.map((_, k) => (at(i + 1)[k]! - at(i - 1)[k]! + 2 * (at(i + 2)[k]! - at(i - 2)[k]!)) / 5),
  ]);
}
