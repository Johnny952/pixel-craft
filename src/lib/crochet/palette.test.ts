import { describe,it,expect } from 'vitest';
import { defaultProject } from './defaults';
import { projectSchema } from './project-schema';
import { removeFromPalette } from './palette';
import type { Project } from './types';

const project=():Project=>({...defaultProject(),
  palette:[{id:'black',name:'Negro',hex:'#000000'},{id:'grey',name:'Gris',hex:'#222222'},{id:'white',name:'Blanco',hex:'#ffffff'}],
  pattern:{cols:4,rows:1,cells:[0,1,2,-1]},progress:{mode:'row',step:1,position:0}});

describe('removeFromPalette',()=>{
  it('merges a color into the chosen one and reindexes the cells',()=>{
    const p=removeFromPalette(project(),0,2);
    expect(p.palette.map(c=>c.id)).toEqual(['grey','white']);
    expect(p.pattern?.cells).toEqual([1,0,1,-1]);
  });
  it('reassigns to the nearest color when no target is given',()=>{
    expect(removeFromPalette(project(),0).pattern?.cells).toEqual([0,0,1,-1]);
  });
  it('leaves the project untouched when the target no longer exists',()=>{
    const p=project();
    expect(removeFromPalette(p,0,3)).toBe(p);
    expect(removeFromPalette(p,3,0)).toBe(p);
    expect(removeFromPalette(p,1,1)).toBe(p);
  });
  it('never removes the last color',()=>{
    const p={...project(),palette:project().palette.slice(0,1),pattern:null};
    expect(removeFromPalette(p,0)).toBe(p);
  });
  it('stays loadable after merging repeatedly with a stale target',()=>{
    let p=project();for(let i=0;i<3;i++)p=removeFromPalette(p,0,2);
    expect(projectSchema.safeParse(p).success).toBe(true);
  });
});
