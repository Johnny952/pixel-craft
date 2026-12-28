import { beforeEach,describe,expect,it } from 'vitest';
import { installFakeIndexedDB } from '@/test/fake-indexeddb';
import { defaultProject } from './defaults';
import { discardUnreadable,loadProject,saveProject } from './storage';

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(()=>{db=installFakeIndexedDB();});
const broken=()=>({...defaultProject(),name:'x'.repeat(201)});

describe('browser storage',()=>{
  it('loads back what was saved',async()=>{
    const p={...defaultProject(),name:'Manta'};await saveProject(p);
    expect(await loadProject()).toEqual({project:p,unreadable:[]});
  });
  it('is empty on the first visit',async()=>expect(await loadProject()).toEqual({project:null,unreadable:[]}));
  it('refuses to overwrite a good project with one it could not load back',async()=>{
    const good={...defaultProject(),name:'Bueno'};await saveProject(good);
    await expect(saveProject(broken())).rejects.toThrow();
    expect((await loadProject()).project?.name).toBe('Bueno');
  });
  it('reports a save the browser aborts, and closes the connection',async()=>{
    db.fail.commit=true;
    await expect(saveProject(defaultProject())).rejects.toThrow('disk full');
    expect(db.openConnections()).toBe(0);
  });
  it('sets an unreadable project aside instead of dropping it',async()=>{
    db.seed('current',broken());
    expect(await loadProject()).toEqual({project:null,unreadable:[broken()]});
    await saveProject({...defaultProject(),name:'Nuevo'});
    const again=await loadProject();
    expect(again.project?.name).toBe('Nuevo');expect(again.unreadable).toEqual([broken()]);
  });
  it('keeps earlier copies when another project becomes unreadable',async()=>{
    db.seed('current',{first:true});await loadProject();
    db.seed('current',{second:true});
    expect((await loadProject()).unreadable).toEqual([{first:true},{second:true}]);
  });
  it('leaves the stored project where it is when it cannot be set aside',async()=>{
    db.seed('current',broken());db.fail.commit=true;
    await expect(loadProject()).rejects.toThrow('disk full');
    expect(db.read('current')).toEqual(broken());
  });
  it('tells a read failure apart from an empty store',async()=>{
    await saveProject(defaultProject());db.fail.read=true;
    await expect(loadProject()).rejects.toThrow('unreadable');
    db.fail.read=false;db.fail.open=true;
    await expect(loadProject()).rejects.toThrow('blocked');
  });
  it('discards the copies only when asked, keeping the project',async()=>{
    db.seed('current',broken());await loadProject();await saveProject(defaultProject());
    await discardUnreadable();
    const after=await loadProject();expect(after.unreadable).toEqual([]);expect(after.project).not.toBeNull();
  });
});
