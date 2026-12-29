import { describe, expect, it } from 'vitest';
import { oldProject } from '@/test/old-project';
import { applyCompilation } from './compilation-result';
import { defaultProject, emptyProject } from './defaults';
import { adoptPattern, changedText, colorCountChanged, inputMarks, readingChange, recalculation } from './recalculation';
import type { Layer, Project } from './types';

/** As saved before patterns noted what they were made with. */
const fromVersionOne = (): Project => {
  const p = defaultProject();
  return { ...p, pattern: { cols: 64, rows: 64, cells: p.pattern!.cells } };
};
const compiled = (p: Project = defaultProject()): Project =>
  applyCompilation(p, { cells: Array<number>(p.settings.cols * p.settings.rows).fill(0), palette: [[0, 0, 0]] }, p.settings.cols, p.settings.rows);
const withColors = (p: Project, colors = 5): Project => ({ ...p, compile: { ...p.compile, colors } });
const layer = (p: Project, patch: Partial<Layer>): Project => ({ ...p, layers: p.layers.map((l) => ({ ...l, ...patch })) });

describe('old projects', () => {
  it('un proyecto viejo, sin madeWith, no se recalcula solo', () => {
    const old = adoptPattern(fromVersionOne());
    expect(recalculation(old)).toEqual({ state: 'current', changed: [] });
    expect(recalculation(withColors(old))).toEqual({ state: 'ask', changed: ['colors'] });
  });
  it('un proyecto viejo cuya medida ya no coincide pregunta', () => {
    const p = oldProject(); // has madeFor
    const resized = adoptPattern({ ...p, settings: { ...p.settings, cols: 70 } });
    expect(recalculation(resized)).toEqual({ state: 'ask', changed: ['size'] });
    const other = adoptPattern({ ...p, settings: { ...p.settings, stitch: 'dc' } });
    expect(recalculation(other)).toEqual({ state: 'ask', changed: ['stitch'] });
  });
  it('without madeFor the size comes from the pattern itself', () => {
    const p = fromVersionOne();
    expect(recalculation(adoptPattern({ ...p, settings: { ...p.settings, rows: 50 } }))).toEqual({ state: 'ask', changed: ['size'] });
    // Filet has two stitches per cell: the pattern is twice as wide as the settings.
    const filet: Project = { ...p, settings: { ...p.settings, stitch: 'filet', cols: 32 } };
    expect(recalculation(adoptPattern(filet)).state).toBe('current');
  });
  it('adoptPattern dos veces da lo mismo', () => {
    const once = adoptPattern(fromVersionOne());
    expect(once.pattern).toMatchObject({ paletteEdited: true });
    expect(adoptPattern(once)).toBe(once);
  });
  it('adoptPattern changes nothing but the pattern marks', () => {
    const p = { ...fromVersionOne(), workedSeconds: 90, lineNotes: { f0: { text: 'Aumento' } } };
    const { pattern, ...rest } = adoptPattern(p);
    const { madeWith, paletteEdited, ...stitches } = pattern!;
    expect({ ...rest, pattern: stitches }).toEqual(p);
    expect([madeWith !== undefined, paletteEdited]).toEqual([true, true]);
  });
  it('leaves alone a project without a pattern or with its marks', () => {
    const empty = emptyProject(), done = compiled();
    expect(empty.pattern).toBeNull();
    expect(adoptPattern(empty)).toBe(empty);
    expect(adoptPattern(done)).toBe(done);
    expect(done.pattern?.paletteEdited).toBeUndefined();
  });
});

describe('recalculation', () => {
  it('the example is born with its marks, not retouched', () => {
    const p = defaultProject();
    expect(p.pattern?.madeWith).toEqual(inputMarks(p));
    expect(p.pattern?.paletteEdited).toBeUndefined();
    expect(adoptPattern(p)).toBe(p);
    expect(recalculation(p)).toEqual({ state: 'current', changed: [] });
    expect(recalculation(withColors(p))).toEqual({ state: 'auto', changed: ['colors'] });
    expect(recalculation(layer(p, { x: p.layers[0]!.x + 1 }))).toEqual({ state: 'auto', changed: ['photo'] });
  });
  it('applyCompilation notes the inputs and clears paletteEdited with a new palette', () => {
    const base = withColors(adoptPattern(fromVersionOne()));
    const p = { ...base, compile: { ...base.compile, autoPalette: true } };
    const done = compiled(p);
    expect(done.pattern?.madeWith).toEqual(inputMarks(p));
    expect(done.pattern?.paletteEdited).toBeUndefined();
    expect(recalculation(done)).toEqual({ state: 'current', changed: [] });
  });
  it('sin nada protegido se recalcula solo', () => {
    expect(recalculation(withColors(compiled()))).toEqual({ state: 'auto', changed: ['colors'] });
  });
  it('a photo without a pattern yet is calculated alone', () => {
    expect(recalculation({ ...emptyProject(), layers: defaultProject().layers })).toEqual({ state: 'auto', changed: [] });
  });
  it.each<[string, (p: Project) => Project]>([
    ['edited', (p) => ({ ...p, pattern: { ...p.pattern!, edited: true } })],
    ['paletteEdited', (p) => ({ ...p, pattern: { ...p.pattern!, paletteEdited: true } })],
    ['nota', (p) => ({ ...p, lineNotes: { f0: { marked: true } } })],
    ['avance', (p) => ({ ...p, progress: { ...p.progress, position: 1 } })],
  ])('con %s pregunta', (_, protect) => {
    expect(recalculation(withColors(protect(compiled()))).state).toBe('ask');
    expect(recalculation(protect(compiled())).state).toBe('current');
  });
  it('sin foto visible nunca recalcula', () => {
    const p = withColors(compiled());
    for (const q of [layer(p, { visible: false }), { ...p, layers: [] }, emptyProject()])
      expect(recalculation(q)).toEqual({ state: 'current', changed: [] });
  });
  it('cambiar un color de la paleta no cuenta como entrada', () => {
    const p = compiled();
    expect(inputMarks({ ...p, palette: [{ id: 'x', name: 'X', hex: '#123456' }] })).toEqual(inputMarks(p));
  });
  it('mover la foto cuenta como photo; el brillo, como adjustments', () => {
    const p = compiled();
    expect(recalculation(layer(p, { x: p.layers[0]!.x + 1 })).changed).toEqual(['photo']);
    expect(recalculation(layer(p, { src: 'data:image/png;base64,AAAA' })).changed).toEqual(['photo']);
    expect(recalculation({ ...p, compile: { ...p.compile, brightness: 10 } }).changed).toEqual(['adjustments']);
    expect(recalculation({ ...p, compile: { ...p.compile, background: '#000000' } }).changed).toEqual(['colors']);
    expect(recalculation({ ...p, compile: { ...p.compile, autoPalette: true } }).changed).toEqual(['colors']);
  });
  it('ignores what does not change the drawing', () => {
    const p = compiled(), hidden = { ...p.layers[0]!, id: 'other', visible: false };
    expect(inputMarks(layer(p, { name: 'Otro', id: 'z' }))).toEqual(inputMarks(p));
    expect(inputMarks({ ...p, layers: [...p.layers, hidden] })).toEqual(inputMarks(p));
    expect(inputMarks({ ...p, settings: { ...p.settings, reading: 'linear', start: 'tl', gaugeRows: 33, yarn: { ballMetres: 100 } } })).toEqual(inputMarks(p));
  });
  it('the sample gauge counts with the custom stitch', () => {
    const d = defaultProject();
    const p = compiled({ ...d, settings: { ...d.settings, stitch: 'custom' } });
    expect(recalculation({ ...p, settings: { ...p.settings, gaugeRows: 33 } }).changed).toEqual(['stitch']);
  });
  it('gives short marks that do not depend on the order of the keys', () => {
    const p = defaultProject();
    const reversed = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).reverse()) as T;
    expect(inputMarks({ ...p, compile: reversed(p.compile), layers: p.layers.map(reversed) })).toEqual(inputMarks(p));
    for (const mark of Object.values(inputMarks(p))) expect(mark.length).toBeLessThanOrEqual(16);
  });
  it('changedText', () => {
    expect(changedText(['colors'])).toBe('Cambiaste el número de colores. El patrón sigue como estaba');
    expect(changedText(['size', 'stitch'])).toBe('Cambiaste el tamaño y la puntada. El patrón sigue como estaba');
    expect(changedText(['size', 'photo', 'adjustments'])).toBe('Cambiaste el tamaño, la foto y los ajustes. El patrón sigue como estaba');
  });
});

describe('colorCountChanged', () => {
  const options = (p: Project, patch: Partial<Project['compile']>): Project => ({ ...p, compile: { ...p.compile, ...patch } });
  it('notices another number of colors, whatever else changed with it', () => {
    const p = compiled();
    for (const patch of [{}, { background: '#000000' }, { autoPalette: true }, { background: '#000000', autoPalette: true }])
      expect(colorCountChanged(options(p, { ...patch, colors: 4 }))).toBe(true);
  });
  it('ignores the background and the automatic palette with the same number', () => {
    const p = compiled();
    expect(colorCountChanged(p)).toBe(false);
    expect(colorCountChanged(options(p, { background: '#000000', autoPalette: true }))).toBe(false);
  });
  it('compares with the number of the last calculation', () => {
    const p = withColors(compiled(), 4);
    expect(colorCountChanged(compiled(p))).toBe(false);
  });
  it('has nothing to compare without a marked pattern', () => {
    expect(colorCountChanged(withColors(emptyProject()))).toBe(false);
    expect(colorCountChanged(withColors(fromVersionOne()))).toBe(false);
  });
});

describe('readingChange', () => {
  const warning = 'Cambiará el orden en que lees las vueltas.';
  const knitted = (position: number, from: 'sc' | 'c2c', to: 'sc' | 'c2c', reading: 'zigzag' | 'linear' | 'diagonal'): Project => {
    const base = defaultProject();
    const made = compiled({ ...base, settings: { ...base.settings, stitch: from } });
    return { ...made, settings: { ...made.settings, stitch: to, reading }, progress: { ...made.progress, position } };
  };

  it('avisa si hay avance y al recalcular se leerá de otra forma', () => {
    expect(readingChange(knitted(3, 'sc', 'c2c', 'zigzag'))).toBe(warning);
    expect(readingChange(knitted(3, 'c2c', 'sc', 'diagonal'))).toBe(warning);
  });

  it('calla sin avance', () => {
    expect(readingChange(knitted(0, 'sc', 'c2c', 'zigzag'))).toBeNull();
  });

  it('calla si la lectura queda igual, aunque la puntada cambie', () => {
    expect(readingChange(knitted(3, 'c2c', 'sc', 'linear'))).toBeNull();
    // Ya estaba en diagonal: settingsAfterCompile devuelve otro objeto con el mismo valor.
    expect(readingChange(knitted(3, 'sc', 'c2c', 'diagonal'))).toBeNull();
    expect(readingChange(knitted(3, 'sc', 'sc', 'zigzag'))).toBeNull();
  });
});
