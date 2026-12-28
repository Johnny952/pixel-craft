import { describe,expect,it } from 'vitest';
import { defaultProject } from './defaults';
import { projectSchema } from './project-schema';

describe('project files',()=>{
  it('JSON roundtrip retains images, palette, compiled cells and knitting progress',()=>{const p=defaultProject();p.progress={mode:'stitch',step:5,position:130};const r=projectSchema.parse(JSON.parse(JSON.stringify(p)));expect(r).toEqual(p);});
  it('rejects invalid cell counts instead of loading a broken project',()=>{const p=defaultProject();if(p.pattern)p.pattern.cells=[0];expect(projectSchema.safeParse(p).success).toBe(false);});
  it('rejects an outside image URL instead of sending user content to another host',()=>{const p=defaultProject();if(p.layers[0])p.layers[0].src='https://example.com/private.png';expect(projectSchema.safeParse(p).success).toBe(false);});
});
