import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { installFakeIndexedDB } from '@/test/fake-indexeddb';
import { defaultProject } from './defaults';
import { adoptPattern } from './recalculation';
import type { Project } from './types';
import { deleteProject,loadProject,openProject,saveProject } from './storage';
import { keepUnsaved } from './unsaved';

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(()=>{db=installFakeIndexedDB();localStorage.clear();});
afterEach(()=>{vi.restoreAllMocks();localStorage.clear();});

// Loading adopts the pattern, so what comes back is compared with an adopted one.
const base=():Project=>adoptPattern({...defaultProject(),name:'Manta',workedSeconds:10});
const advanced=(p:Project,position:number):Project=>({...p,progress:{...p.progress,position}});
const position=(p:unknown)=>(p as Project|null|undefined)?.progress.position;

describe('changes kept while the page closes',()=>{
  it('are added to the project the next time it loads, and stored',async()=>{
    const p=base();await saveProject('a',p);keepUnsaved('a',p,advanced(p,64));
    expect((await loadProject()).project).toEqual(advanced(p,64));
    expect(position(db.read('project:a'))).toBe(64);expect(localStorage.length).toBe(0);
  });
  it('are also added when the project is opened from the list',async()=>{
    const p=base();await saveProject('a',p);await saveProject('b',base());keepUnsaved('b',p,advanced(p,64));
    expect(position((await openProject('b')).project)).toBe(64);
    expect(position((await openProject('a')).project)).toBe(p.progress.position);
  });
  it('do not include the images when those did not change',()=>{
    const p=base();keepUnsaved('a',p,advanced(p,64));
    const raw=localStorage.getItem(localStorage.key(0)!)!;
    expect(raw).toContain('64');expect(raw).not.toContain('layers');expect(raw).not.toContain('cells');
  });
  it('can remove an optional field',async()=>{
    const p=base();await saveProject('a',p);keepUnsaved('a',p,{...p,workedSeconds:undefined});
    expect((await loadProject()).project?.workedSeconds).toBeUndefined();
  });
  it('are forgotten once a later save finishes, also from another tab',async()=>{
    const p=base();await saveProject('a',p);keepUnsaved('a',p,advanced(p,64));
    await saveProject('a',advanced(p,128));
    expect(position((await loadProject()).project)).toBe(128);
  });
  it('survive an older save that finishes afterwards',async()=>{
    const p=base();await saveProject('a',p);
    const older=saveProject('a',advanced(p,32));keepUnsaved('a',p,advanced(p,64));await older;
    expect(position((await loadProject()).project)).toBe(64);
  });
  it('are shown and kept when they cannot be stored yet',async()=>{
    const p=base();await saveProject('a',p);keepUnsaved('a',p,advanced(p,64));
    // Reading works; the save that follows does not fit on the disk.
    const put=vi.spyOn(Storage.prototype,'getItem').mockImplementationOnce(function(this:Storage,key){
      put.mockRestore();db.fail.commit=true;return this.getItem(key);
    });
    expect(position((await loadProject()).project)).toBe(64);
    expect(position(db.read('project:a'))).toBe(p.progress.position);
    db.fail.commit=false;expect(position((await loadProject()).project)).toBe(64);
    expect(position(db.read('project:a'))).toBe(64);
  });
  it('that would break the project are ignored',async()=>{
    const p=base();await saveProject('a',p);
    for(const bad of [advanced(p,-1),{...p,name:3 as unknown as string}]){
      keepUnsaved('a',p,bad);expect((await loadProject()).project).toEqual(p);expect(localStorage.length).toBe(0);
    }
    keepUnsaved('a',p,advanced(p,64));localStorage.setItem(localStorage.key(0)!,'{roto');
    expect((await loadProject()).project).toEqual(p);
  });
  it('go away with the deleted project',async()=>{
    const p=base();await saveProject('a',p);keepUnsaved('a',p,advanced(p,64));await deleteProject('a');
    expect(localStorage.length).toBe(0);
  });
  it('a full or blocked localStorage does not break anything',async()=>{
    const p=base();
    for(const method of ['getItem','setItem','removeItem'] as const)
      vi.spyOn(Storage.prototype,method).mockImplementation(()=>{throw new DOMException('full','QuotaExceededError');});
    await saveProject('a',p);expect(()=>keepUnsaved('a',p,advanced(p,64))).not.toThrow();
    expect((await loadProject()).project).toEqual(p);
  });
});
