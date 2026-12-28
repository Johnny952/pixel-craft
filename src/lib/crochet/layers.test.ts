import { describe,it,expect } from 'vitest';
import { layerProblem } from './layers';
import type { Layer } from './types';

const layer=(p:Partial<Layer>={}):Layer=>({id:'a',name:'foto.png',src:'data:image/png;base64,AA==',naturalW:10,naturalH:10,x:0,y:0,scale:1,rotation:0,flipX:false,flipY:false,opacity:1,visible:true,crop:{x:0,y:0,w:1,h:1},...p});

describe('layerProblem',()=>{
  it('accepts an image the saved project can hold',()=>expect(layerProblem(layer(),0)).toBeNull());
  it('rejects a format that would make the saved project unreadable',()=>expect(layerProblem(layer({src:'data:image/gif;base64,AA=='}),0)).toMatch(/PNG, JPG, WebP o SVG/));
  it('rejects images too large for the saved project',()=>expect(layerProblem(layer({naturalW:60000}),0)).toMatch(/grande/));
  it('rejects layer 101',()=>{expect(layerProblem(layer(),99)).toBeNull();expect(layerProblem(layer(),100)).toMatch(/100 capas/);});
});
