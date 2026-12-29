import { defaultProject, NEW_PROJECT_NAME } from './defaults';
import { DEMO_LAYER_ID, DEMO_PALETTE, demoLayer } from './demo';
import { layerSchema, MAX_LAYERS } from './project-schema';
import { layerSize } from './render';
import type { Layer, PaletteColor, Project } from './types';

/** Why this layer cannot be added (null if it can): a layer the schema rejects would make the saved project unreadable. */
export function layerProblem(layer: Layer, count: number): string | null {
  if(count>=MAX_LAYERS)return `Un proyecto admite como máximo ${MAX_LAYERS} capas.`;
  const parsed=layerSchema.safeParse(layer);
  if(parsed.success)return null;
  const field=parsed.error.issues[0]?.path[0];
  if(field==='src')return 'Formato no compatible. Usa PNG, JPG, WebP o SVG.';
  if(field==='naturalW'||field==='naturalH')return 'La imagen no tiene un tamaño válido o es demasiado grande.';
  return 'No se puede usar esta imagen.';
}

const DEMO_NAME=defaultProject().name;
/** Compared by value, not by reference: the saved demo comes back as a copy. Hiding the layer is not work to protect. */
const layerValue=(l:Layer)=>JSON.stringify(layerSchema.parse({...l,visible:true}));
const paletteValue=(p:PaletteColor[])=>JSON.stringify(p.map(c=>[c.id,c.hex.toLowerCase(),c.name]));

/** The project still shows the sample garden and holds nothing the user made. */
function isUntouchedDemo(p: Project): boolean {
  if(p.progress.position>0||p.lineNotes||p.pattern?.edited||p.layers.length>1)return false;
  if(paletteValue(p.palette)!==paletteValue(DEMO_PALETTE))return false;
  const layer=p.layers[0];
  return !layer||(layer.id===DEMO_LAYER_ID&&layerValue(layer)===layerValue(demoLayer()));
}

/** Adds an uploaded image. On the untouched demo it starts the user's own project: the empty palette makes the first compilation take its colours from the image. */
export function addImage(project: Project, layer: Layer): Project {
  if(isUntouchedDemo(project))return {...project,name:project.name===DEMO_NAME?NEW_PROJECT_NAME:project.name,layers:[layer],palette:[],pattern:null,workedSeconds:undefined};
  return project.layers.length>=MAX_LAYERS?project:{...project,layers:[...project.layers,layer]};
}

/** Same layer, moved just enough: one smaller than the grid stays whole inside it, a larger one never uncovers it. */
export function keepLayerInside(layer: Layer, world: { width: number; height: number }): Layer {
  const {w,h}=layerSize(layer),angle=layer.rotation*Math.PI/180,cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
  const keep=(center:number,size:number,total:number)=>{
    const a=size/2,b=total-size/2;
    return Math.min(Math.max(center,Math.min(a,b)),Math.max(a,b));
  };
  return {...layer,x:keep(layer.x,w*cos+h*sin,world.width),y:keep(layer.y,w*sin+h*cos,world.height)};
}
