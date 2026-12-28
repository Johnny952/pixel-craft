import type { Project } from './types';
import { colorDist, hexToRgb } from './color';
import { removeColor } from './reading';

function nearestColor(palette: Project['palette'], index: number): number | undefined {
  const source=palette[index];
  if(!source)return undefined;
  let best=Infinity,target:number|undefined;
  palette.forEach((c,i)=>{
    if(i===index)return;
    const d=colorDist(hexToRgb(source.hex),hexToRgb(c.hex));
    if(d<best){best=d;target=i;}
  });
  return target;
}

/**
 * Removes a color and hands its stitches to `into` (or to the nearest color).
 * Indices that no longer exist leave the project as is: cells must never point outside the palette.
 */
export function removeFromPalette(project: Project, index: number, into?: number): Project {
  const {palette,pattern}=project;
  const target=into??nearestColor(palette,index);
  if(palette.length<2||target===undefined||target===index||!palette[index]||!palette[target])return project;
  return {...project,palette:palette.filter((_,i)=>i!==index),pattern:pattern?{...pattern,cells:removeColor(pattern.cells,index,target)}:null};
}
