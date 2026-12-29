import { describe,it,expect } from 'vitest';
import { applyCompilation,compilationLoss,outdatedPattern } from './compilation-result';
import { defaultProject } from './defaults';
import { hexToRgb } from './color';
import { runPipeline } from './pipeline';
import { projectSchema } from './project-schema';
import { STITCHES,physicalDimensions } from './stitches';
import type { Project,Settings } from './types';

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
  it('the advances to undo last as long as the progress they belong to',()=>{
    const p=working();
    const walked={...p,progress:{...p.progress,trail:[1]}};
    expect(applyCompilation(walked,result(4),2,2).progress.trail).toEqual([1]);
    expect(applyCompilation(walked,result(4),4,1).progress.trail??[]).toEqual([]);
  });
  it('recompiling at another size restarts the progress',()=>{
    expect(applyCompilation(working(),result(4),4,1).progress.position).toBe(0);
    expect(applyCompilation(working(),result(6),3,2).progress.position).toBe(0);
  });
  it('a fresh compilation is not marked as edited by hand',()=>{
    const p=working();expect(applyCompilation({...p,pattern:{...p.pattern,edited:true}},result(4),2,2).pattern?.edited).toBeFalsy();
  });
  it('notes last as long as the size of the pattern',()=>{
    const noted={...working(),progress:{...working().progress,position:0},lineNotes:{f0:{text:'Aumento'}}};
    expect(applyCompilation(noted,result(4),2,2).lineNotes).toEqual(noted.lineNotes);
    expect(compilationLoss(noted,2,2)).toBeNull();
    expect(applyCompilation(noted,result(6),3,2).lineNotes).toBeUndefined();
    expect(compilationLoss(noted,3,2)).toBe('Cambia el tamaño del patrón: se borrarán las notas y marcas de Tejer.');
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

describe('pattern compiled for other settings',()=>{
  const compile=(p:Project,cols:number,rows:number)=>applyCompilation(p,{cells:Array<number>(cols*rows).fill(0),palette:[[0,0,0]]},cols,rows);
  const compiled=(settings:Partial<Settings>={})=>{const p=defaultProject();const s={...p.settings,cols:2,rows:2,...settings};const d=physicalDimensions(s);return compile({...p,settings:s},d.cols,d.rows);};
  const change=(p:Project,settings:Partial<Settings>):Project=>({...p,settings:{...p.settings,...settings}});
  it('is up to date right after compiling, for every stitch',()=>{
    for(const {id} of STITCHES)expect(outdatedPattern(compiled({stitch:id}))).toBeNull();
  });
  it('tells when the stitch changed, even if the size in stitches is the same',()=>expect(outdatedPattern(change(compiled(),{stitch:'dc'}))).toBe('la puntada'));
  it('tells when the size changed',()=>expect(outdatedPattern(change(compiled(),{cols:3}))).toBe('el tamaño'));
  it('names both when stitch and size changed',()=>expect(outdatedPattern(change(compiled(),{stitch:'dc',rows:3}))).toBe('la puntada y el tamaño'));
  it('the gauge only matters with the custom stitch',()=>{
    expect(outdatedPattern(change(compiled({stitch:'custom'}),{gaugeRows:33}))).toBe('el calibre');
    expect(outdatedPattern(change(compiled(),{gaugeRows:33}))).toBeNull();
  });
  it('the working order does not make it outdated',()=>expect(outdatedPattern(change(compiled(),{reading:'diagonal',start:'tl'}))).toBeNull());
  it('going back to the compiled settings or compiling again clears it',()=>{
    const p=change(compiled(),{stitch:'dc'});
    expect(outdatedPattern(change(p,{stitch:'sc'}))).toBeNull();
    expect(outdatedPattern(compile(p,2,2))).toBeNull();
  });
  it('nothing to tell without a pattern',()=>expect(outdatedPattern({...change(compiled(),{stitch:'dc'}),pattern:null})).toBeNull());
  it('covers the sample project',()=>{
    expect(outdatedPattern(defaultProject())).toBeNull();
    expect(outdatedPattern(change(defaultProject(),{stitch:'dc'}))).toBe('la puntada');
  });
  it('survives save and load',()=>expect(outdatedPattern(projectSchema.parse(change(compiled(),{stitch:'dc'})) as Project)).toBe('la puntada'));
  it('older projects without the record load and are judged by their size only',()=>{
    const p=compiled();const old=projectSchema.parse({...p,pattern:{cols:2,rows:2,cells:[0,0,0,0]}}) as Project;
    expect(outdatedPattern(old)).toBeNull();
    expect(outdatedPattern(change(old,{stitch:'dc'}))).toBeNull();
    expect(outdatedPattern(change(old,{stitch:'filet'}))).toBe('la puntada o el tamaño');
  });
});

describe('threads changed by hand',()=>{
  const req=(p:Project)=>({w:2,h:1,rgba:new Uint8ClampedArray([0,180,70,255,20,60,230,255]),cols:2,rows:1,opts:p.compile,palette:p.palette.map(c=>hexToRgb(c.hex))});
  const threads=(paletteEdited?:boolean):Project=>({...defaultProject(),palette:[{id:'green',name:'Mi verde',hex:'#00b446'},{id:'blue',name:'Mi azul',hex:'#143ce6'}],pattern:{cols:4,rows:4,cells:Array<number>(16).fill(0),...(paletteEdited?{paletteEdited}:{})}});
  const compile=(p:Project,used=p.compile)=>applyCompilation(p,runPipeline({...req(p),opts:used},[255,255,255]),2,1,used);
  it('stay noted when recalculating keeps them, even at another size',()=>{
    const compiled=compile(threads(true));
    expect(compiled.palette).toEqual(threads().palette);
    expect(compiled.pattern?.paletteEdited).toBe(true);
  });
  it('are no longer noted once the palette comes new from the photo',()=>{
    const p=threads(true);
    expect(compile(p,{...p.compile,autoPalette:true}).pattern?.paletteEdited).toBeUndefined();
    expect(compile({...p,compile:{...p.compile,autoPalette:true}}).pattern?.paletteEdited).toBeUndefined();
    expect(compile({...p,palette:[]}).pattern?.paletteEdited).toBeUndefined();
  });
  it('are not noted if they were never changed',()=>expect(compile(threads()).pattern).not.toHaveProperty('paletteEdited'));
});
