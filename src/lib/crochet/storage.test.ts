import { describe,expect,it } from 'vitest';
import { defaultProject } from './defaults';
import { projectSchema } from './project-schema';

describe('project files',()=>{
  it('JSON keeps the notes and marks and still accepts projects without them',()=>{
    const read=(lineNotes?:unknown)=>projectSchema.safeParse(JSON.parse(JSON.stringify({...defaultProject(),lineNotes})));
    const notes={f0:{text:'Aumento'},c12:{marked:true}};
    expect(read(notes).data?.lineNotes).toEqual(notes);
    expect(read().success).toBe(true);
    expect(read({otra:{text:'a'}}).success).toBe(false);
    expect(read({f0:{text:'a'.repeat(501)}}).success).toBe(false);
  });
  it('JSON keeps the time spent and still accepts projects without it',()=>{
    const read=(workedSeconds?:unknown)=>projectSchema.safeParse(JSON.parse(JSON.stringify({...defaultProject(),workedSeconds})));
    expect(read(3725).data?.workedSeconds).toBe(3725);
    expect(read().success).toBe(true);
    expect(read(-1).success).toBe(false);
    expect(read('mucho').success).toBe(false);
  });
  it('JSON keeps the advances that can be undone and still accepts projects without them',()=>{
    const p=defaultProject();
    const read=(trail?:unknown)=>projectSchema.safeParse(JSON.parse(JSON.stringify({...p,progress:{...p.progress,position:9,trail}})));
    expect(read([2,5]).data?.progress.trail).toEqual([2,5]);
    expect(read().success).toBe(true);
    expect(read(['x']).success).toBe(false);
  });
  it('JSON roundtrip retains images, palette, compiled cells and knitting progress',()=>{const p=defaultProject();p.progress={mode:'stitch',step:5,position:130};const r=projectSchema.parse(JSON.parse(JSON.stringify(p)));expect(r).toEqual(p);});
  it('rejects invalid cell counts instead of loading a broken project',()=>{const p=defaultProject();if(p.pattern)p.pattern.cells=[0];expect(projectSchema.safeParse(p).success).toBe(false);});
  it('rejects an outside image URL instead of sending user content to another host',()=>{const p=defaultProject();if(p.layers[0])p.layers[0].src='https://example.com/private.png';expect(projectSchema.safeParse(p).success).toBe(false);});
});
