// Does the saved pattern still match its photo and settings?
import { projectStarted } from "./knitting";
import { MAX_LAYERS } from "./project-schema";
import type { InputPart, Pattern, Project, ReadingMode, StitchId } from "./types";

export type { InputPart };

const PART_NAMES: Record<InputPart, string> = {
  size: "el tamaño",
  stitch: "la puntada",
  colors: "el número de colores",
  photo: "la foto",
  adjustments: "los ajustes",
};

/** cyrb53: short, synchronous and the same in every session. */
function hash(text: string): string {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// Images are large data URLs and a drag replaces the layer on every move: hash each image once.
const images = new Map<string, string>();
function imageHash(src: string): string {
  let mark = images.get(src);
  if (mark === undefined) {
    mark = hash(src);
    if (images.size >= MAX_LAYERS) images.delete(images.keys().next().value!);
    images.set(src, mark);
  }
  return mark;
}

const markOf = (value: unknown) => hash(JSON.stringify(value));

/** One mark per group of inputs. The palette is a result, not an input. */
export function inputMarks(project: Project): Record<InputPart, string> {
  const { settings, compile, layers } = project;
  const { colors, background, autoPalette, ...adjustments } = compile;
  return {
    size: markOf([settings.cols, settings.rows]),
    // The sample only shapes the drawing with the custom stitch.
    stitch: markOf(
      settings.stitch === "custom"
        ? [settings.stitch, settings.gaugeStitches, settings.gaugeRows]
        : [settings.stitch],
    ),
    // The number stays readable: see colorCountChanged.
    colors: `${colors}.${markOf([background, autoPalette])}`,
    photo: markOf(
      layers
        .filter((l) => l.visible)
        .map((l) => [
          imageHash(l.src),
          l.naturalW,
          l.naturalH,
          l.x,
          l.y,
          l.scale,
          l.rotation,
          l.flipX,
          l.flipY,
          l.opacity,
          [l.crop.x, l.crop.y, l.crop.w, l.crop.h],
        ]),
    ),
    adjustments: markOf(Object.entries(adjustments).sort(([a], [b]) => (a < b ? -1 : 1))),
  };
}

/** The size and stitch a pattern saved before `madeWith` was drawn with. */
function drawnWith({ settings }: Project, pattern: Pattern): Project["settings"] {
  if (pattern.madeFor) return { ...settings, ...pattern.madeFor };
  return {
    ...settings,
    cols: pattern.cols / (settings.stitch === "filet" ? 2 : 1),
    rows: pattern.rows / (settings.stitch === "mosaic" ? 2 : 1),
  };
}

/**
 * Gives an older pattern its marks: the current inputs, except size and stitch,
 * which come from the pattern. What was retouched cannot be known, so it counts
 * as retouched.
 */
export function adoptPattern(project: Project): Project {
  const { pattern } = project;
  if (!pattern || pattern.madeWith) return project;
  const madeWith = inputMarks({ ...project, settings: drawnWith(project, pattern) });
  return { ...project, pattern: { ...pattern, madeWith, paletteEdited: true } };
}

export function recalculation(project: Project): {
  state: "current" | "auto" | "ask";
  changed: InputPart[];
} {
  // Without a photo there is nothing to calculate from.
  if (!project.layers.some((l) => l.visible)) return { state: "current", changed: [] };
  const { pattern, lineNotes } = adoptPattern(project);
  if (!pattern) return { state: "auto", changed: [] };
  const now = inputMarks(project);
  const changed = (Object.keys(PART_NAMES) as InputPart[]).filter(
    (part) => now[part] !== pattern.madeWith![part],
  );
  if (!changed.length) return { state: "current", changed };
  const protectedWork =
    pattern.edited ||
    pattern.paletteEdited ||
    Object.keys(lineNotes ?? {}).length > 0 ||
    projectStarted(project);
  return { state: protectedWork ? "ask" : "auto", changed };
}

/** Whether the number of colors is another one than the pattern was made with. */
export function colorCountChanged({ compile, pattern }: Project): boolean {
  const made = pattern?.madeWith?.colors;
  return made !== undefined && Number.parseInt(made, 10) !== compile.colors;
}

export function changedText(changed: InputPart[]): string {
  if (!changed.length) return "";
  const names = changed.map((part) => PART_NAMES[part]);
  const last = names.pop()!;
  const list = names.length ? `${names.join(", ")} y ${last}` : last;
  return `Cambiaste ${list}. El patrón sigue como estaba`;
}

/** C2C is read diagonally and the rest are not. */
const readingFor = (stitch: StitchId, reading: ReadingMode): ReadingMode =>
  stitch === "c2c" ? "diagonal" : reading === "diagonal" ? "zigzag" : reading;

/** Whether the pattern was made with C2C, as its mark says; null without a pattern. */
function madeWithC2C(project: Project): boolean | null {
  const { pattern } = adoptPattern(project);
  if (!pattern) return null;
  const c2c: Project = { ...project, settings: { ...project.settings, stitch: "c2c" } };
  return pattern.madeWith!.stitch === inputMarks(c2c).stitch;
}

/**
 * The settings with another stitch. A pattern is worked and written by its reading,
 * so with one the reading waits until it is recalculated.
 */
export const withStitch = (project: Project, stitch: StitchId): Project["settings"] => ({
  ...project.settings,
  stitch,
  reading: project.pattern
    ? project.settings.reading
    : readingFor(stitch, project.settings.reading),
});

/** The settings once the pattern of `project` gives way to one with the current stitch. */
export function settingsAfterCompile(project: Project): Project["settings"] {
  const { settings } = project;
  const was = madeWithC2C(project);
  if (was === null || was === (settings.stitch === "c2c")) return settings;
  return { ...settings, reading: readingFor(settings.stitch, settings.reading) };
}

/** What to warn before recalculating, when the rounds already knitted would read another way. */
export const readingChange = (project: Project): string | null =>
  projectStarted(project) && settingsAfterCompile(project).reading !== project.settings.reading
    ? "Cambiará el orden en que lees las vueltas."
    : null;

/** The reading to go back to: the one for the stitch that rules what is on screen. */
export const defaultReading = (project: Project, fallback: ReadingMode): ReadingMode =>
  (madeWithC2C(project) ?? project.settings.stitch === "c2c") ? "diagonal" : fallback;
