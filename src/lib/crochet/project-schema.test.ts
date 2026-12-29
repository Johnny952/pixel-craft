import { expect, it } from 'vitest';
import { defaultProject } from './defaults';
import { projectSchema } from './project-schema';
import { adoptPattern, recalculation } from './recalculation';

it('el esquema conserva madeWith y paletteEdited al exportar e importar', () => {
  const p = adoptPattern(defaultProject());
  const read = projectSchema.parse(JSON.parse(JSON.stringify(p)));
  expect(read).toEqual(p);
  expect(read.pattern).toMatchObject({ paletteEdited: true, madeWith: p.pattern!.madeWith });
  expect(recalculation(read)).toEqual({ state: 'current', changed: [] });
});
