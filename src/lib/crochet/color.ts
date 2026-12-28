export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  let h = hex.replace("#", "").trim();
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.padEnd(6, "0").slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Perceptually weighted squared distance (redmean). */
export function colorDist(a: RGB, b: RGB) {
  const rm = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
}

export function nearestIndex(c: RGB, pal: RGB[]) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < pal.length; i++) {
    const entry = pal[i]; if (!entry) continue;
    const d = colorDist(c, entry);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

export function isValidHex(h: string) { return /^#?[0-9a-fA-F]{6}$/.test(h.trim()); }
