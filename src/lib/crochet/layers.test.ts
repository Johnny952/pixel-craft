import { describe,it,expect } from 'vitest';
import { defaultProject } from './defaults';
import { addImage, keepLayerInside, layerProblem } from './layers';
import { projectSchema } from './project-schema';
import { adoptPattern } from './recalculation';
import { oldProject } from '@/test/old-project';
import type { Layer, Project } from './types';

const layer=(p:Partial<Layer>={}):Layer=>({id:'a',name:'foto.png',src:'data:image/png;base64,AA==',naturalW:10,naturalH:10,x:0,y:0,scale:1,rotation:0,flipX:false,flipY:false,opacity:1,visible:true,crop:{x:0,y:0,w:1,h:1},...p});

describe('layerProblem',()=>{
  it('accepts an image the saved project can hold',()=>expect(layerProblem(layer(),0)).toBeNull());
  it('rejects a format that would make the saved project unreadable',()=>expect(layerProblem(layer({src:'data:image/gif;base64,AA=='}),0)).toMatch(/PNG, JPG, WebP o SVG/));
  it('rejects images too large for the saved project',()=>expect(layerProblem(layer({naturalW:60000}),0)).toMatch(/grande/));
  it('rejects layer 101',()=>{expect(layerProblem(layer(),99)).toBeNull();expect(layerProblem(layer(),100)).toMatch(/100 capas/);});
});

describe('addImage',()=>{
  const photo=layer({id:'photo'});
  const demo=(p:Partial<Project>={}):Project=>({...defaultProject(),...p});
  const ids=(p:Project)=>p.layers.map(l=>l.id);
  const expectSwapped=(p:Project)=>{
    expect(ids(p)).toEqual(['photo']);
    expect(p.palette).toEqual([]); // an empty palette makes the next compilation take the colours from the photo
    expect(p.pattern).toBeNull();
  };
  const expectKept=(before:Project)=>{
    const after=addImage(before,photo);
    expect(after).toEqual({...before,layers:[...before.layers,photo]});
  };

  it('replaces the untouched demo, its colours and its pattern',()=>{
    const before=demo();const after=addImage(before,photo);
    expectSwapped(after);
    expect(after.name).toBe('Mi nuevo patrón');
    expect(after.settings).toEqual(before.settings);
    expect(projectSchema.safeParse(after).success).toBe(true);
  });
  it('recognises the demo after it was saved and loaded',()=>expectSwapped(addImage(projectSchema.parse(JSON.parse(JSON.stringify(demo()))) as Project,photo)));
  it('recognises the demo saved before patterns had marks, also once adopted',()=>{
    expectSwapped(addImage(oldProject(),photo));
    const adopted=adoptPattern(oldProject());
    expect(adopted.pattern?.paletteEdited).toBe(true);
    expectSwapped(addImage(adopted,photo));
  });
  it('replaces the demo after it was only recompiled',()=>expectSwapped(addImage(demo({pattern:{cols:2,rows:1,cells:[0,1]}}),photo)));
  it('does not carry the time spent on the demo to the new project',()=>{
    const after=addImage(demo({workedSeconds:90}),photo);
    expectSwapped(after);
    expect(after.workedSeconds).toBeUndefined();
  });
  it('replaces the demo colours when its layer was hidden or deleted first',()=>{
    expectSwapped(addImage(demo({layers:[]}),photo));
    expectSwapped(addImage(demo({layers:demo().layers.map(l=>({...l,visible:false}))}),photo));
  });
  it('keeps a name the user chose',()=>expect(addImage(demo({name:'Manta de Ana'}),photo).name).toBe('Manta de Ana'));
  it('adds the second photo next to the first',()=>expect(ids(addImage(addImage(demo(),photo),layer({id:'two'})))).toEqual(['photo','two']));

  it('keeps a demo with notes',()=>expectKept(demo({lineNotes:{f0:{marked:true}}})));
  it('keeps a demo already being crocheted',()=>expectKept(demo({progress:{mode:'row',step:5,position:3}})));
  it('keeps a demo with stitches painted by hand',()=>expectKept(demo({pattern:{...defaultProject().pattern!,edited:true}})));
  it('keeps a demo with changed colours',()=>expectKept(demo({palette:defaultProject().palette.map((c,i)=>i?c:{...c,hex:'#000000'})})));
  it('keeps a demo layer that was moved',()=>expectKept(demo({layers:demo().layers.map(l=>({...l,x:l.x+5}))})));
  it('keeps the work when there are other layers',()=>expectKept(demo({layers:[...demo().layers,layer({id:'mine'})]})));
  it('does not go over the layer limit',()=>{
    const full=demo({layers:Array.from({length:100},(_,i)=>layer({id:`l${i}`}))});
    expect(addImage(full,photo)).toBe(full);
  });
});

describe('keepLayerInside',()=>{
  const world={width:100,height:60};
  const at=(p:Partial<Layer>)=>{const {x,y}=keepLayerInside(layer(p),world);return [x,y].map(n=>Math.round(n*1000)/1000);};
  it('leaves an image that is already inside where it is',()=>{const l=layer({x:20,y:30});expect(keepLayerInside(l,world)).toEqual(l);});
  it('stops a smaller image at each edge of the grid',()=>{
    expect(at({x:-500,y:-500})).toEqual([5,5]);
    expect(at({x:500,y:500})).toEqual([95,55]);
  });
  it('never uncovers the grid with a larger image',()=>{
    expect(at({scale:20,x:-500,y:-500})).toEqual([0,-40]);
    expect(at({scale:20,x:500,y:500})).toEqual([100,100]);
  });
  it('treats each axis on its own',()=>expect(at({naturalW:200,x:500,y:500})).toEqual([100,55]));
  it('measures the cropped image',()=>expect(at({crop:{x:0,y:0,w:.5,h:1},x:-9,y:-9})).toEqual([2.5,5]));
  it('measures the rotated image',()=>{
    expect(at({naturalW:40,rotation:90,x:-9,y:-9})).toEqual([5,20]);
    expect(at({rotation:45,x:-9,y:-9})).toEqual([7.071,7.071]);
  });
});
