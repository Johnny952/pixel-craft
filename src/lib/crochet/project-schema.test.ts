import { expect, it } from 'vitest';
import { oldProject } from '@/test/old-project';
import { projectSchema } from './project-schema';
import { adoptPattern, recalculation } from './recalculation';

it('el esquema conserva madeWith y paletteEdited al exportar e importar', () => {
  const p = adoptPattern(oldProject());
  const read = projectSchema.parse(JSON.parse(JSON.stringify(p)));
  expect(read).toEqual(p);
  expect(read.pattern).toMatchObject({ paletteEdited: true, madeWith: p.pattern!.madeWith });
  expect(recalculation(read)).toEqual({ state: 'current', changed: [] });
});
