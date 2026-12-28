import { describe,it,expect } from 'vitest';
import { applyCompilation,compilationLoss } from './compilation-result';
import { defaultProject } from './defaults';
import { runPipeline } from './pipeline';
import { projectSchema } from './project-schema';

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

describe('work already done on the pattern',()=>{
  const working=()=>({...defaultProject(),palette:[{id:'a',name:'A',hex:'#000000'}],pattern:{cols:2,rows:2,cells:[0,0,0,0]},progress:{mode:'row' as const,step:1,position:3}});
  const result=(n:number)=>({cells:Array<number>(n).fill(0),palette:[[0,0,0]] as [number,number,number][]});
  it('recompiling at the same size keeps the progress',()=>expect(applyCompilation(working(),result(4),2,2).progress.position).toBe(3));
  it('recompiling at another size restarts the progress',()=>{
    expect(applyCompilation(working(),result(4),4,1).progress.position).toBe(0);
    expect(applyCompilation(working(),result(6),3,2).progress.position).toBe(0);
  });
  it('a fresh compilation is not marked as edited by hand',()=>{
    const p=working();expect(applyCompilation({...p,pattern:{...p.pattern,edited:true}},result(4),2,2).pattern?.edited).toBeFalsy();
  });
  it('nothing is lost when only progress exists and the size is unchanged',()=>expect(compilationLoss(working(),2,2)).toBeNull());
  it('nothing is lost without a pattern',()=>expect(compilationLoss({...working(),pattern:null},2,2)).toBeNull());
  it('warns when the size change restarts the progress',()=>{
    const p=working();expect(compilationLoss(p,3,2)).toMatch(/progreso/);
    expect(compilationLoss({...p,progress:{...p.progress,position:0}},3,2)).toBeNull();
  });
  it('warns when stitches painted by hand would be replaced',()=>{
    const p=working();const edited={...p,pattern:{...p.pattern,edited:true}};
    expect(compilationLoss(edited,2,2)).toMatch(/a mano/);expect(compilationLoss(edited,2,2)).not.toMatch(/progreso/);
  });
  it('remembers manual edits across save and load',()=>{
    const p=working();expect(projectSchema.parse({...p,pattern:{...p.pattern,edited:true}}).pattern?.edited).toBe(true);
    expect(projectSchema.safeParse(p).success).toBe(true);
  });
});
