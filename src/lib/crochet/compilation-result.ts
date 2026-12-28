import type { CompileResult } from './pipeline';
import type { Project } from './types';
import { rgbToHex } from './color';

/** Cells always reference the exact ordered palette returned by their compilation. */
export function applyCompilation(project: Project, result: CompileResult, cols: number, rows: number): Project {
  if(result.cells.length!==cols*rows||!result.palette.length||result.cells.some(i=>!Number.isInteger(i)||i<0||i>=result.palette.length)) {
    throw new Error('El patrón compilado no corresponde a su paleta.');
  }
  const palette=result.palette.map((rgb,i)=>{
    const hex=rgbToHex(rgb);
    const indexed=project.palette[i];
    const previous=indexed?.hex.toLowerCase()===hex?indexed:project.palette.find(c=>c.hex.toLowerCase()===hex);
    return previous?{...previous,hex}:{id:`compiled-${i}-${hex.slice(1)}`,hex,name:`Hilo ${i+1}`};
  });
  return {...project,palette,pattern:{cols,rows,cells:result.cells},progress:{...project.progress,position:0}};
}

export function compilationInputs(p:Project) {
  return JSON.stringify([p.settings,p.layers,p.compile,p.palette]);
}
