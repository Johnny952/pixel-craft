import { act,cleanup,renderHook } from '@testing-library/react';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { installFakeIndexedDB } from '@/test/fake-indexeddb';
import { defaultProject } from '@/lib/crochet/defaults';
import type { Project } from '@/lib/crochet/types';
import { useProject } from './use-project';

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(()=>{vi.useFakeTimers();db=installFakeIndexedDB();localStorage.setItem('punto-palette-default-v2','done');});
afterEach(()=>{cleanup();vi.useRealTimers();localStorage.clear();});

const wait=(ms=0)=>act(()=>vi.advanceTimersByTimeAsync(ms));
const start=async()=>{const h=renderHook(()=>useProject());await wait();return h;};
const named=(name:string):Project=>({...defaultProject(),name});
const stored=()=>(db.read('current') as Project|undefined)?.name;

describe('useProject',()=>{
  it('saves a change after a pause',async()=>{
    const {result}=await start();act(()=>result.current.update(p=>({...p,name:'Manta'})));
    expect(result.current.saved).toBe('saving');await wait(600);
    expect(stored()).toBe('Manta');expect(result.current.saved).toBe('saved');
  });
  it('an idle tab does not overwrite newer work from another tab',async()=>{
    db.seed('current',named('Viejo'));const {result}=await start();expect(result.current.saved).toBe('saved');
    db.seed('current',named('Nuevo'));await wait(1000);
    window.dispatchEvent(new Event('pagehide'));await wait();
    expect(stored()).toBe('Nuevo');
  });
  it('leaving the page saves a change that was still waiting',async()=>{
    const {result}=await start();act(()=>result.current.update(p=>({...p,name:'Prisa'})));
    window.dispatchEvent(new Event('pagehide'));await wait();
    expect(stored()).toBe('Prisa');
  });
  it('says so when saving fails, and saves on the next change',async()=>{
    const {result}=await start();db.fail.commit=true;
    act(()=>result.current.update(p=>({...p,name:'A'})));await wait(600);
    expect(result.current.saved).toBe('error');
    db.fail.commit=false;act(()=>result.current.update(p=>({...p,name:'B'})));await wait(600);
    expect(result.current.saved).toBe('saved');expect(stored()).toBe('B');
  });
  it('never writes over a project it failed to read',async()=>{
    db.seed('current',named('Intacto'));db.fail.read=true;const {result}=await start();
    expect(result.current.loaded).toBe(true);expect(result.current.saved).toBe('blocked');
    db.fail.read=false;act(()=>result.current.update(p=>({...p,name:'Encima'})));await wait(600);
    window.dispatchEvent(new Event('pagehide'));await wait();
    expect(stored()).toBe('Intacto');expect(result.current.saved).toBe('blocked');
  });
  it('offers the unreadable copy until it is discarded',async()=>{
    db.seed('current',{roto:true});const {result}=await start();
    expect(result.current.unreadable).toEqual([{roto:true}]);
    await act(()=>result.current.discardUnreadable());
    expect(result.current.unreadable).toEqual([]);expect(db.read('unreadable')).toBeUndefined();
  });
  it('stores the one-time palette migration',async()=>{
    localStorage.clear();const p=named('Antiguo');db.seed('current',{...p,compile:{...p.compile,autoPalette:true}});
    await start();await wait(600);
    expect((db.read('current') as Project).compile.autoPalette).toBe(false);
  });
});
