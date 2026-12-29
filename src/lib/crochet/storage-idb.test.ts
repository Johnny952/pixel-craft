import { beforeEach,describe,expect,it,vi } from 'vitest';
import { installFakeIndexedDB } from '@/test/fake-indexeddb';
import { defaultProject } from './defaults';
import { adoptPattern } from './recalculation';
import { deleteProject,discardUnreadable,listProjects,loadProject,openProject,saveProject } from './storage';

let db: ReturnType<typeof installFakeIndexedDB>;
beforeEach(()=>{db=installFakeIndexedDB();});
const broken=()=>({...defaultProject(),name:'x'.repeat(201)});
const named=(name:string)=>({...defaultProject(),name});
const names=async()=>(await listProjects()).map(p=>p.name);

describe('browser storage',()=>{
  it('loads back what was saved',async()=>{
    const p=adoptPattern({...defaultProject(),name:'Manta'});await saveProject('a',p);
    expect(await loadProject()).toEqual({id:'a',project:p,unreadable:[]});
  });
  it('is empty on the first visit',async()=>expect(await loadProject()).toEqual({id:null,project:null,unreadable:[]}));
  it('refuses to overwrite a good project with one it could not load back',async()=>{
    const good={...defaultProject(),name:'Bueno'};await saveProject('a',good);
    await expect(saveProject('a',broken())).rejects.toThrow();
    expect((await loadProject()).project?.name).toBe('Bueno');
  });
  it('reports a save the browser aborts, and closes the connection',async()=>{
    db.fail.commit=true;
    await expect(saveProject('a',defaultProject())).rejects.toThrow('disk full');
    expect(db.openConnections()).toBe(0);
  });
  it('sets an unreadable project aside instead of dropping it',async()=>{
    db.seed('current',broken());
    expect(await loadProject()).toEqual({id:null,project:null,unreadable:[broken()]});
    await saveProject('a',named('Nuevo'));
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
    await saveProject('a',defaultProject());db.fail.read=true;
    await expect(loadProject()).rejects.toThrow('unreadable');
    db.fail.read=false;db.fail.open=true;
    await expect(loadProject()).rejects.toThrow('blocked');
  });
  it('discards the copies only when asked, keeping the project',async()=>{
    db.seed('current',broken());await loadProject();await saveProject('a',defaultProject());
    await discardUnreadable();
    const after=await loadProject();expect(after.unreadable).toEqual([]);expect(after.project).not.toBeNull();
  });
});

describe('several projects',()=>{
  it('adopts the single project of earlier versions',async()=>{
    db.seed('current',named('De antes'));
    const {id,project}=await loadProject();
    expect(project?.name).toBe('De antes');expect(db.read('current')).toBeUndefined();
    expect(await listProjects()).toMatchObject([{id,name:'De antes'}]);
    expect(await loadProject()).toMatchObject({id,project:{name:'De antes'}});
  });
  it('keeps the earlier project where it is when it cannot be adopted',async()=>{
    db.seed('current',named('De antes'));db.fail.commit=true;
    await expect(loadProject()).rejects.toThrow('disk full');
    expect(db.read('current')).toEqual(named('De antes'));
  });
  it('adds what a tab with the earlier version saves, without replacing the rest',async()=>{
    await saveProject('a',named('Manta'));db.seed('current',named('Pestaña vieja'));
    expect((await loadProject()).project?.name).toBe('Pestaña vieja');
    expect((await names()).sort()).toEqual(['Manta','Pestaña vieja']);
  });
  it('saving one project leaves the others alone',async()=>{
    await saveProject('a',named('Manta'));await saveProject('b',named('Gorro'));await saveProject('b',named('Gorro azul'));
    expect((await openProject('a')).project?.name).toBe('Manta');
    expect((await openProject('b')).project?.name).toBe('Gorro azul');
    expect(await names()).toHaveLength(2);
  });
  it('starts with the last opened project, whatever is saved later',async()=>{
    await saveProject('a',named('Manta'));await saveProject('b',named('Gorro'));
    expect((await loadProject()).id).toBe('a');
    await openProject('b');await saveProject('a',named('Manta 2'));
    expect((await loadProject()).id).toBe('b');
  });
  it('starts with a project saved to be opened',async()=>{
    await saveProject('a',named('Manta'));await saveProject('b',named('Gorro'),true);
    expect((await loadProject()).id).toBe('b');
  });
  it('lists the size and date, latest first',async()=>{
    const now=vi.spyOn(Date,'now');
    now.mockReturnValue(1000);await saveProject('a',named('Manta'));
    now.mockReturnValue(3000);await saveProject('b',named('Gorro'));
    now.mockReturnValue(5000);await saveProject('a',named('Manta'));now.mockRestore();
    const {cols,rows}=defaultProject().settings;
    expect(await listProjects()).toEqual([{id:'a',name:'Manta',cols,rows,updated:5000,percent:0,started:false},{id:'b',name:'Gorro',cols,rows,updated:3000,percent:0,started:false}]);
  });
  it('deletes only the chosen project',async()=>{
    await saveProject('a',named('Manta'));await saveProject('b',named('Gorro'));await deleteProject('a');
    expect(await names()).toEqual(['Gorro']);expect(db.read('project:a')).toBeUndefined();
    expect(await loadProject()).toEqual({id:null,project:null,unreadable:[]});
  });
  it('sets one unreadable project aside and keeps the rest',async()=>{
    await saveProject('a',named('Manta'));await saveProject('b',named('Gorro'));db.seed('project:b',broken());
    expect(await openProject('b')).toEqual({id:null,project:null,unreadable:[broken()]});
    expect(await names()).toEqual(['Manta']);expect(db.read('project:b')).toBeUndefined();
    expect((await loadProject()).project?.name).toBe('Manta');
  });
  it('drops from the list a project that is no longer there',async()=>{
    await saveProject('a',named('Manta'));await saveProject('b',named('Gorro'));db.seed('project:b',undefined);
    expect((await openProject('b')).project).toBeNull();expect(await names()).toEqual(['Manta']);
  });
});
