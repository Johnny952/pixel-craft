export type StitchId = "sc" | "hdc" | "dc" | "c2c" | "filet" | "mosaic" | "custom";
export type ReadingMode = "zigzag" | "linear" | "diagonal";
export type Corner = "bl" | "br" | "tl" | "tr";

/** What the user measured in their own 10 × 10 cm sample. */
export interface YarnSample { stitches?: number | undefined; metres?: number | undefined }

export interface YarnSettings {
  samples?: Partial<Record<StitchId, YarnSample | undefined>> | undefined;
  ballMetres?: number | undefined; // length of the ball the user buys
}

export interface Settings {
  cols: number;
  rows: number;
  stitch: StitchId;
  gaugeStitches: number; // stitches per 10cm (custom)
  gaugeRows: number; // rows per 10cm (custom)
  reading: ReadingMode;
  start: Corner;
  yarn?: YarnSettings | undefined; // only for the size and yarn estimates; missing = typical values
}

export interface Crop { x: number; y: number; w: number; h: number } // fractions 0..1

export interface Layer {
  id: string;
  name: string;
  src: string; // data URL
  naturalW: number;
  naturalH: number;
  x: number; // center, world px
  y: number;
  scale: number; // world px per source px
  rotation: number; // degrees
  flipX: boolean;
  flipY: boolean;
  opacity: number;
  crop: Crop;
  visible: boolean;
}

export interface PaletteColor { id: string; hex: string; name: string }

export type Resample = "nearest" | "bilinear" | "lanczos" | "area";
export type Quantizer = "kmeans" | "median";
export type Dither = "none" | "fs" | "ordered";

export interface CompileOptions {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  sharpen: number; // 0..200 (%)
  smoothing: number; // 0..10 bilateral strength
  posterize: number; // 0 = off, else levels 2..16
  resample: Resample;
  colors: number; // 2..32
  quantizer: Quantizer;
  autoPalette: boolean;
  dither: Dither;
  ditherStrength: number; // 0..100
  background: string; // hex fill for empty areas
}

/** The settings that decide a pattern's shape. */
export type PatternShape = Pick<Settings, "stitch" | "cols" | "rows" | "gaugeStitches" | "gaugeRows">;

/** The inputs a pattern is calculated from, grouped as the person knows them. */
export type InputPart = "size" | "stitch" | "colors" | "photo" | "adjustments";

export interface Pattern {
  cols: number;
  rows: number;
  cells: number[]; // palette index, -1 = empty
  edited?: boolean | undefined; // stitches painted by hand since the last compilation
  madeFor?: PatternShape | undefined; // settings it was compiled with; missing in older projects
  /** A mark of each input at the last calculation. */
  madeWith?: Record<InputPart, string> | undefined;
  /** Yarns changed by hand since the last calculation. */
  paletteEdited?: boolean | undefined;
}

export type AdvanceMode = "row" | "col" | "stitch";

export interface Progress {
  mode: AdvanceMode; step: number; position: number;
  /** Where each of the last advances started, oldest first, so "Anterior" can undo them exactly. */
  trail?: number[] | undefined;
}

export interface LineNote { text?: string | undefined; marked?: boolean | undefined }
export type LineNotes = Record<string, LineNote>;

export interface Project {
  version: 1;
  name: string;
  settings: Settings;
  layers: Layer[];
  compile: CompileOptions;
  palette: PaletteColor[];
  pattern: Pattern | null;
  progress: Progress;
  /** Notes and marks of rows, columns or diagonals, by lineKey. */
  lineNotes?: LineNotes | undefined;
  /** Seconds spent knitting, measured with the timer in Tejer. */
  workedSeconds?: number | undefined;
}
