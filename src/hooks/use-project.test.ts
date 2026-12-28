import { act,cleanup,renderHook } from '@testing-library/react';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { installFakeIndexedDB } from '@/test/fake-indexeddb';
import { defaultProject } from '@/lib/crochet/defaults';
import type { Project } from '@/lib/crochet/types';
import { listProjects,saveProject } from '@/lib/crochet/storage';
import { useProject } from './use-project';

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(()=>{vi.useFakeTimers();db=installFakeIndexedDB();localStorage.setItem('punto-palette-default-v2','done');});
afterEach(()=>{cleanup();vi.useRealTimers();localStorage.clear();});

const wait=(ms=0)=>act(()=>vi.advanceTimersByTimeAsync(ms));
const start=async()=>{const h=renderHook(()=>useProject());await wait();return h;};
const named=(name:string):Project=>({...defaultProject(),name});
const seed=(id:string,p:Project)=>saveProject(id,p);
const projectOf=(id:string)=>db.read(`project:${id}`) as Project|undefined;
const stored=(id:string)=>projectOf(id)?.name;

describe('useProject',()=>{
  it('is choosing until a project is started, opened or created',async()=>{
    const {result}=await start();expect(result.current.choosing).toBe(true);
    act(()=>result.current.update(p=>p));expect(result.current.choosing).toBe(true);
    act(()=>result.current.update(p=>({...p,name:'Manta'})));expect(result.current.choosing).toBe(false);
  });
  it('is not choosing while loading, nor with a stored project',async()=>{
    await seed('a',named('Manta'));const {result}=renderHook(()=>useProject());
    expect(result.current.choosing).toBe(false);await wait();expect(result.current.choosing).toBe(false);
  });
  it('lets you choose when the browser storage is blocked, and works in memory',async()=>{
    db.fail.open=true;const {result}=await start();expect(result.current.choosing).toBe(true);
    await act(()=>result.current.create(defaultProject()));
    expect(result.current.choosing).toBe(false);expect(result.current.saved).toBe('blocked');
  });
  it('saves a change after a pause',async()=>{
    const {result}=await start();act(()=>result.current.update(p=>({...p,name:'Manta'})));
    expect(result.current.saved).toBe('saving');await wait(600);
    expect(stored(result.current.id)).toBe('Manta');expect(result.current.saved).toBe('saved');
  });
  it('an idle tab does not overwrite newer work from another tab',async()=>{
    await seed('a',named('Viejo'));const {result}=await start();expect(result.current.saved).toBe('saved');
    await seed('a',named('Nuevo'));await wait(1000);
    window.dispatchEvent(new Event('pagehide'));await wait();
    expect(stored('a')).toBe('Nuevo');
  });
  it('leaving the page saves a change that was still waiting',async()=>{
    const {result}=await start();act(()=>result.current.update(p=>({...p,name:'Prisa'})));
    window.dispatchEvent(new Event('pagehide'));await wait();
    expect(stored(result.current.id)).toBe('Prisa');
  });
  // The browser drops the save that starts while the page unloads.
  const reload=async(h:{unmount:()=>void})=>{
    db.fail.commit=true;window.dispatchEvent(new Event('pagehide'));await wait();
    h.unmount();db.fail.commit=false;return start();
  };
  it('a change made just before reloading is still there',async()=>{
    await seed('a',named('Manta'));const h=await start();
    act(()=>h.result.current.update(p=>({...p,workedSeconds:90,progress:{...p.progress,position:64}})));
    const {result}=await reload(h);
    expect(result.current.project.progress.position).toBe(64);expect(result.current.project.workedSeconds).toBe(90);
    expect(projectOf('a')?.progress.position).toBe(64);expect(result.current.saved).toBe('saved');
  });
  it('reloading with nothing pending leaves nothing behind',async()=>{
    await seed('a',named('Manta'));const h=await start();const before=localStorage.length;
    window.dispatchEvent(new Event('pagehide'));await wait();
    expect(localStorage.length).toBe(before);h.unmount();
  });
  it('says so when saving fails, and saves on the next change',async()=>{
    const {result}=await start();db.fail.commit=true;
    act(()=>result.current.update(p=>({...p,name:'A'})));await wait(600);
    expect(result.current.saved).toBe('error');
    db.fail.commit=false;act(()=>result.current.update(p=>({...p,name:'B'})));await wait(600);
    expect(result.current.saved).toBe('saved');expect(stored(result.current.id)).toBe('B');
  });
  it('never writes over a project it failed to read',async()=>{
    await seed('a',named('Intacto'));db.fail.read=true;const {result}=await start();
    expect(result.current.loaded).toBe(true);expect(result.current.saved).toBe('blocked');
    db.fail.read=false;act(()=>result.current.update(p=>({...p,name:'Encima'})));await wait(600);
    window.dispatchEvent(new Event('pagehide'));await wait();
    expect(stored('a')).toBe('Intacto');expect(result.current.saved).toBe('blocked');
  });
  it('offers the unreadable copy until it is discarded',async()=>{
    db.seed('current',{roto:true});const {result}=await start();
    expect(result.current.unreadable).toEqual([{roto:true}]);
    await act(()=>result.current.discardUnreadable());
    expect(result.current.unreadable).toEqual([]);expect(db.read('unreadable')).toBeUndefined();
  });
  it('stores the one-time palette migration',async()=>{
    localStorage.clear();const p=named('Antiguo');await seed('a',{...p,compile:{...p.compile,autoPalette:true}});
    await start();await wait(600);
    expect(projectOf('a')?.compile.autoPalette).toBe(false);
  });
});

describe('several projects',()=>{
  it('a new project is stored apart and is the one that opens next time',async()=>{
    await seed('a',named('Manta'));const {result,unmount}=await start();
    await act(()=>result.current.create(named('Gorro')));
    expect(result.current.project.name).toBe('Gorro');expect(result.current.saved).toBe('saved');
    expect(stored('a')).toBe('Manta');expect(stored(result.current.id)).toBe('Gorro');
    unmount();expect((await start()).result.current.project.name).toBe('Gorro');
  });
  it('opening another project first saves what was pending, each in its place',async()=>{
    await seed('a',named('Manta'));await seed('b',named('Gorro'));const {result}=await start();
    act(()=>result.current.update(p=>({...p,name:'Manta azul'})));
    let opened;await act(async()=>{opened=await result.current.open('b');});await wait(1000);
    expect(opened).toBe(true);expect(result.current.id).toBe('b');expect(result.current.project.name).toBe('Gorro');
    expect(stored('a')).toBe('Manta azul');expect(stored('b')).toBe('Gorro');
  });
  it('ignores a change that arrives late from the previous project',async()=>{
    await seed('a',named('Manta'));await seed('b',named('Gorro'));const {result}=await start();
    const late=result.current.update;await act(async()=>{await result.current.open('b');});
    act(()=>late(p=>({...p,name:'Tarde'})));await wait(600);
    expect(result.current.project.name).toBe('Gorro');expect(stored('b')).toBe('Gorro');
  });
  it('stays in the project when the other one cannot be read, and offers its copy',async()=>{
    await seed('a',named('Manta'));await seed('b',named('Gorro'));const {result}=await start();
    db.seed('project:b',{roto:true});
    let opened;await act(async()=>{opened=await result.current.open('b');});
    expect(opened).toBe(false);expect(result.current.id).toBe('a');expect(result.current.unreadable).toEqual([{roto:true}]);
  });
  it('stays in the project when the new one cannot be stored',async()=>{
    await seed('a',named('Manta'));const {result}=await start();db.fail.commit=true;
    await act(async()=>{await expect(result.current.create(named('Gorro'))).rejects.toThrow('disk full');});
    expect(result.current.id).toBe('a');expect(result.current.project.name).toBe('Manta');
  });
  it('flush tells whether everything is saved',async()=>{
    const {result}=await start();const flush=()=>act(()=>result.current.flush());
    expect(await flush()).toBe(true);
    act(()=>result.current.update(p=>({...p,name:'A'})));db.fail.commit=true;expect(await flush()).toBe(false);
    db.fail.commit=false;expect(await flush()).toBe(true);expect(stored(result.current.id)).toBe('A');
  });
  it("without storage, a new project does not count as kept",async()=>{
    db.fail.open=true;
    const {result}=await start();
    await act(()=>result.current.create(named('Gorro')));
    let ok;await act(async()=>{ok=await result.current.flush();});
    expect(ok).toBe(false);
  });
  it('without storage, a new project still opens and is not claimed as saved',async()=>{
    db.fail.open=true;const {result}=await start();
    await act(()=>result.current.create(named('Gorro')));
    expect(result.current.project.name).toBe('Gorro');expect(result.current.saved).toBe('blocked');
    act(()=>result.current.update(p=>({...p,name:'Gorro 2'})));
    let ok;await act(async()=>{ok=await result.current.flush();});expect(ok).toBe(false);
  });
  it('the untouched example is not listed',async()=>{
    await start();await wait(1000);expect(await listProjects()).toEqual([]);
  });
});
