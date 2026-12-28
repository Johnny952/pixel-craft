import { layerSchema, MAX_LAYERS } from './project-schema';
import type { Layer } from './types';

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
