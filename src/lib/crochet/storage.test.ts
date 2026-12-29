import { beforeEach,describe,expect,it,vi } from 'vitest';
import { installFakeIndexedDB } from '@/test/fake-indexeddb';
import { oldProject } from '@/test/old-project';
import { defaultProject,emptyProject } from './defaults';
import { projectSchema } from './project-schema';
import { recalculation } from './recalculation';
import { deleteProject,listProjects,loadProject,openProject,rememberStep,saveProject } from './storage';
import { projectThumb } from './thumbnail';
import type { Project } from './types';
import { keepUnsaved } from './unsaved';

vi.mock('./thumbnail',async(original)=>{
  const real=await original<typeof import('./thumbnail')>();
  return {...real,projectThumb:vi.fn(real.projectThumb)};
});
const draw=vi.mocked(projectThumb);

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

describe('project summaries',()=>{
  let db: ReturnType<typeof installFakeIndexedDB>;
  beforeEach(()=>{db=installFakeIndexedDB();draw.mockReset().mockReturnValue('data:dibujo');});
  const project=(position=0):Project=>({...defaultProject(),
    palette:[{id:'r',hex:'#ff0000',name:'Rojo'}],
    pattern:{cols:2,rows:2,cells:[0,0,0,0]},
    progress:{mode:'row',step:1,position},
  });
  const at=(p:Project,position:number):Project=>({...p,progress:{...p.progress,position}});
  const first=async()=>(await listProjects())[0]!;

  it('guarda porcentaje y si empezó',async()=>{
    await saveProject('a',project());
    expect(await first()).toMatchObject({percent:0,started:false,thumb:'data:dibujo'});
    await saveProject('a',project(2));
    expect(await first()).toMatchObject({percent:50,started:true});
  });
  it('no inventa un porcentaje sin patrón',async()=>{
    await saveProject('a',{...defaultProject(),pattern:null});
    expect(await first()).toMatchObject({started:false});
    expect(await first()).not.toHaveProperty('percent');
  });
  it('avanzar no rehace el dibujo',async()=>{
    const p=project();
    await saveProject('avanza',p);await saveProject('avanza',at(p,1));
    expect(draw).toHaveBeenCalledTimes(1);
    draw.mockReturnValue('data:otro');
    await saveProject('avanza',{...p,palette:[...p.palette]});
    expect((await first()).thumb).toBe('data:otro');
  });
  it('si no hay dibujo nuevo conserva el anterior',async()=>{
    await saveProject('falla',project());
    draw.mockReturnValue(undefined);
    await saveProject('falla',project(1));
    expect(await first()).toMatchObject({thumb:'data:dibujo',percent:25});
  });
  it('un trabajo borrado, o uno nuevo, no hereda el dibujo de otro',async()=>{
    const p=project();
    await saveProject('borra',p);await deleteProject('borra');
    draw.mockReturnValue(undefined);
    await saveProject('borra',p);await saveProject('copia',p);
    for(const item of await listProjects())expect(item).not.toHaveProperty('thumb');
  });
  it('rememberStep no cambia updated',async()=>{
    const now=vi.spyOn(Date,'now');
    now.mockReturnValue(1000);await saveProject('a',project());
    now.mockReturnValue(2000);await saveProject('b',project());
    now.mockReturnValue(9000);await rememberStep('a','Fila 2 de 2');await rememberStep('nadie','x');now.mockRestore();
    expect((await listProjects()).map(({id,updated,step})=>({id,updated,step}))).toEqual([
      {id:'b',updated:2000,step:undefined},{id:'a',updated:1000,step:'Fila 2 de 2'}]);
  });
  it('el paso sobrevive a los guardados, aunque ocurran a la vez',async()=>{
    await saveProject('a',project());
    await Promise.all([rememberStep('a','uno'),saveProject('a',project(1))]);
    expect(await first()).toMatchObject({step:'uno',percent:25});
    await Promise.all([saveProject('a',project(2)),rememberStep('a','dos')]);
    expect(await first()).toMatchObject({step:'dos',percent:50});
  });
  it('una biblioteca vieja, sin estos campos, se lee igual',async()=>{
    const items=[{id:'v',name:'Vieja',cols:2,rows:2,updated:7}];
    db.seed('library',{active:'v',items});db.seed('project:v',project(1));
    expect(await listProjects()).toEqual(items);
    await rememberStep('v','Fila 1');
    expect(await listProjects()).toEqual([{...items[0],step:'Fila 1'}]);
  });
  it.each([['openProject',openProject],['loadProject',()=>loadProject()]] as const)(
    '%s completa un resumen de antes sin cambiar fecha, paso ni orden',async(_,open)=>{
    const items=[{id:'b',name:'Otra',cols:2,rows:2,updated:9},{id:'v',name:'Vieja',cols:2,rows:2,updated:7,step:'Fila 1'}];
    db.seed('library',{active:'v',items});db.seed('project:v',project(2));
    expect((await open('v')).project).not.toBeNull();
    expect((db.read('library') as {items:unknown[]}).items).toStrictEqual([
      items[0],{...items[1],percent:50,started:true,thumb:'data:dibujo'}]);
    const written=db.read('library');
    await open('v');
    expect(db.read('library')).toBe(written);
  });
  it('un dibujo que falla no impide abrir ni reescribe cada vez',async()=>{
    db.seed('library',{active:'v',items:[{id:'v',name:'Vieja',cols:2,rows:2,updated:7}]});db.seed('project:v',project(1));
    draw.mockImplementation(()=>{throw new Error('sin dibujo');});
    expect((await openProject('v')).project).not.toBeNull();
    expect(await first()).toMatchObject({percent:25,started:true,updated:7});
    const written=db.read('library');
    expect((await loadProject()).project).not.toBeNull();
    expect(db.read('library')).toBe(written);
  });
  it('sin nada que dibujar se completa una sola vez',async()=>{
    db.seed('library',{active:'v',items:[{id:'v',name:'Vieja',cols:2,rows:2,updated:7}]});db.seed('project:v',emptyProject());
    draw.mockReturnValue(undefined);
    await openProject('v');
    expect(await first()).toMatchObject({started:false,untouched:true,updated:7});
    const written=db.read('library');
    await openProject('v');await loadProject();
    expect(db.read('library')).toBe(written);
  });
  it('marca solo el proyecto nuevo sin tocar',async()=>{
    draw.mockReturnValue(undefined);
    await saveProject('a',emptyProject());
    expect(await first()).toMatchObject({untouched:true});
    await saveProject('a',{...emptyProject(),name:'Bufanda'});
    expect(await first()).not.toHaveProperty('untouched');
  });
});

describe('project thumbnail',()=>{
  const real=async()=>(await vi.importActual<typeof import('./thumbnail')>('./thumbnail')).projectThumb;
  it('draws the yarns of the work, at most 96 px a side',async()=>{
    const filled:string[]=[];
    const ctx={fillStyle:'',fillRect(){filled.push(this.fillStyle);}};
    const sizes:number[]=[];
    const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as never);
    const url=vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockImplementation(function(this:HTMLCanvasElement){
      sizes.push(this.width,this.height);return 'data:image/png;base64,x';
    });
    const thumb=await real();
    expect(thumb({...defaultProject(),palette:[{id:'r',hex:'#ff0000',name:'Rojo'}],pattern:{cols:200,rows:50,cells:Array.from({length:10_000},(_,i)=>i?0:-1)}})).toBe('data:image/png;base64,x');
    expect(Math.max(...sizes)).toBe(96);
    expect(filled).toHaveLength(9999);expect(new Set(filled)).toEqual(new Set(['#ff0000']));
    canvas.mockRestore();url.mockRestore();
  });
  it('gives nothing without a pattern or a canvas, and never throws',async()=>{
    const thumb=await real();
    expect(thumb(defaultProject())).toBeUndefined();
    const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(()=>{throw new Error('sin canvas');});
    expect(thumb({...defaultProject(),pattern:{cols:1,rows:1,cells:[-1]}})).toBeUndefined();
    canvas.mockReturnValue(null);
    expect(thumb({...defaultProject(),pattern:{cols:1,rows:1,cells:[-1]}})).toBeUndefined();
    canvas.mockRestore();
  });
});

describe('patterns saved before noting their inputs',()=>{
  let db: ReturnType<typeof installFakeIndexedDB>;
  beforeEach(()=>{db=installFakeIndexedDB();localStorage.clear();draw.mockReset().mockReturnValue('data:dibujo');});
  const marked={pattern:{paletteEdited:true,madeWith:expect.any(Object)}};

  it('loadProject y openProject devuelven el proyecto ya adoptado, sin cambiar updated',async()=>{
    const now=vi.spyOn(Date,'now').mockReturnValue(1000);
    await saveProject('a',oldProject(),true);
    now.mockReturnValue(9000);
    expect((await loadProject()).project).toMatchObject(marked);
    expect((await openProject('a')).project).toMatchObject(marked);
    expect((await listProjects())[0]?.updated).toBe(1000);
    now.mockRestore();
  });
  it('the single project of an earlier version is adopted too',async()=>{
    db.seed('current',oldProject());
    expect((await loadProject()).project).toMatchObject(marked);
  });
  it('the example saved and reopened is not retouched, and a change in it is not lost',async()=>{
    const p=defaultProject();
    await saveProject('a',p,true);
    const opened=(await openProject('a')).project!;
    expect(opened.pattern?.paletteEdited).toBeUndefined();
    await saveProject('a',{...opened,compile:{...opened.compile,colors:9}});
    expect(recalculation((await loadProject()).project!)).toEqual({state:'auto',changed:['colors']});
  });
  it('a change left unsaved still counts as a change',async()=>{
    const p=oldProject();
    await saveProject('a',p,true);
    keepUnsaved('a',p,{...p,compile:{...p.compile,colors:9}});
    const opened=(await openProject('a')).project!;
    expect(recalculation(opened)).toEqual({state:'ask',changed:['colors']});
    expect((db.read('project:a') as Project).pattern).toMatchObject(marked.pattern);
  });
});
