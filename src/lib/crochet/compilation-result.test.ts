import { describe,it,expect } from 'vitest';
import { applyCompilation } from './compilation-result';
import { defaultProject } from './defaults';
import { runPipeline } from './pipeline';

describe('palette consistency',()=>{
  it('automatic palette generation defaults to off',()=>expect(defaultProject().compile.autoPalette).toBe(false));
  it('first compile saves generated colors with their cells when no yarn palette exists',()=>{
    const p={...defaultProject(),palette:[]};
    const result=runPipeline({w:2,h:1,rgba:new Uint8ClampedArray([0,180,70,255,20,60,230,255]),cols:2,rows:1,opts:p.compile,palette:[]},[255,255,255]);
    const compiled=applyCompilation(p,result,2,1);
    expect(compiled.palette.length).toBeGreaterThan(0);
    expect(compiled.pattern?.cells.every(i=>compiled.palette[i]!==undefined)).toBe(true);
  });
  it('repeated compilation preserves fixed yarn colors, identities, names and point assignments',()=>{
    const p=defaultProject();p.palette=[{id:'green',name:'Mi verde',hex:'#00b446'},{id:'blue',name:'Mi azul',hex:'#143ce6'}];
    const req={w:2,h:1,rgba:new Uint8ClampedArray([0,180,70,255,20,60,230,255]),cols:2,rows:1,opts:{...p.compile,resample:'nearest' as const},palette:[[0,180,70],[20,60,230]] as [number,number,number][]};
    const a=applyCompilation(p,runPipeline(req,[255,255,255]),2,1),b=applyCompilation(a,runPipeline(req,[255,255,255]),2,1);
    expect(a.palette).toEqual(p.palette);expect(a.pattern?.cells).toEqual([0,1]);expect(b).toEqual(a);
  });
  it('refuses invalid palette indices without replacing the original project',()=>{
    const p=defaultProject();expect(()=>applyCompilation(p,{cells:[2],palette:[[0,180,70]]},1,1)).toThrow();expect(p.pattern).not.toBeNull();
  });
});
