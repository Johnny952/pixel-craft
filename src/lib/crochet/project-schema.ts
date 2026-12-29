import { z } from 'zod';
import { MAX_TRAIL } from './reading';
import { MAX_NOTE } from './line-notes';
const finite=z.number().finite();
const dim=finite.int().min(1).max(800);
export const hexSchema=z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const lineNoteSchema=z.object({text:z.string().max(MAX_NOTE).optional(),marked:z.boolean().optional()});
export const MAX_LAYERS=100;
export const MAX_NAME=200;
export const layerSchema=z.object({
  id:z.string(),name:z.string(),src:z.string().refine(s=>/^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(s),'Solo imágenes locales'),
  naturalW:finite.positive().max(50000),naturalH:finite.positive().max(50000),x:finite,y:finite,scale:finite.positive().max(10000),rotation:finite,
  flipX:z.boolean(),flipY:z.boolean(),opacity:finite.min(0).max(1),visible:z.boolean(),crop:z.object({x:finite.min(0).max(1),y:finite.min(0).max(1),w:finite.positive().max(1),h:finite.positive().max(1)}).refine(c=>c.x+c.w<=1.001&&c.y+c.h<=1.001),
});
const shape={cols:dim,rows:dim,stitch:z.enum(['sc','hdc','dc','c2c','filet','mosaic','custom']),gaugeStitches:finite.min(1).max(1000),gaugeRows:finite.min(1).max(1000)};
const stitches=finite.min(0.1).max(1000).optional(),metres=finite.min(0.1).max(10000).optional();
const sample=z.object({stitches,metres}).optional();
const yarn=z.object({samples:z.object({sc:sample,hdc:sample,dc:sample,c2c:sample,filet:sample,mosaic:sample,custom:sample}).optional(),ballMetres:finite.min(1).max(10000).optional()});
export const projectSchema=z.object({
  version:z.literal(1),name:z.string().max(MAX_NAME),
  settings:z.object({...shape,reading:z.enum(['zigzag','linear','diagonal']),start:z.enum(['bl','br','tl','tr']),yarn:yarn.optional()}),
  layers:z.array(layerSchema).max(MAX_LAYERS),
  compile:z.object({brightness:finite.min(-100).max(100),contrast:finite.min(-100).max(100),saturation:finite.min(-100).max(100),sharpen:finite.min(0).max(200),smoothing:finite.min(0).max(10),posterize:finite.min(0).max(16),resample:z.enum(['nearest','bilinear','lanczos','area']),colors:finite.int().min(2).max(32),quantizer:z.enum(['kmeans','median']),autoPalette:z.boolean(),dither:z.enum(['none','fs','ordered']),ditherStrength:finite.min(0).max(100),background:hexSchema}),
  palette:z.array(z.object({id:z.string(),name:z.string().max(MAX_NAME),hex:hexSchema})).max(32),
  pattern:z.object({cols:dim,rows:dim,cells:z.array(finite.int().min(-1).max(31)).max(640000),edited:z.boolean().optional(),madeFor:z.object(shape).optional(),madeWith:z.object({size:z.string(),stitch:z.string(),colors:z.string(),photo:z.string(),adjustments:z.string()}).optional(),paletteEdited:z.boolean().optional()}).nullable(),
  progress:z.object({mode:z.enum(['row','col','stitch']),step:finite.int().min(1).max(640000),position:finite.int().min(0).max(640000),trail:z.array(finite.int().min(0).max(640000)).max(MAX_TRAIL).optional()}),
  lineNotes:z.record(z.string().regex(/^[fcde]\d{1,6}$/),lineNoteSchema).refine(notes=>Object.keys(notes).length<=5000).optional(),
  workedSeconds:finite.int().min(0).optional(),
}).superRefine((p,ctx)=>{
  if(p.pattern&&(p.pattern.cells.length!==p.pattern.cols*p.pattern.rows||p.pattern.cells.some(c=>c>=p.palette.length)||p.progress.position>p.pattern.cells.length))ctx.addIssue({code:'custom',message:'La matriz o el progreso del patrón no son válidos'});
});
