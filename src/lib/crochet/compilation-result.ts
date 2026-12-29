import { buildsPalette, type CompileResult } from './pipeline';
import type { CompileOptions, PatternShape, Project, Settings } from './types';
import { rgbToHex } from './color';
import { inputMarks, settingsAfterCompile } from './recalculation';

const sameSize=(p:Project,cols:number,rows:number)=>p.pattern?.cols===cols&&p.pattern.rows===rows;

/** What the user would lose by replacing the current pattern with one of this size, or null. */
export function compilationLoss(project: Project, cols: number, rows: number): string | null {
  if(!project.pattern)return null;
  const losses:string[]=[];
  if(project.pattern.edited)losses.push('Se perderán los puntos que cambiaste a mano.');
  if(project.progress.position>0&&!sameSize(project,cols,rows))losses.push('Cambia el tamaño del patrón: el progreso de Tejer volverá al principio.');
  if(project.lineNotes&&!sameSize(project,cols,rows))losses.push('Cambia el tamaño del patrón: se borrarán las notas y marcas de Tejer.');
  return losses.length?losses.join('\n'):null;
}

/**
 * Cells always reference the exact ordered palette returned by their compilation.
 * `used` are the options it ran with, when they are not the project's own.
 */
export function applyCompilation(project: Project, result: CompileResult, cols: number, rows: number, used: CompileOptions = project.compile): Project {
  if(result.cells.length!==cols*rows||!result.palette.length||result.cells.some(i=>!Number.isInteger(i)||i<0||i>=result.palette.length)) {
    throw new Error('El patrón compilado no corresponde a su paleta.');
  }
  const palette=result.palette.map((rgb,i)=>{
    const hex=rgbToHex(rgb);
    const indexed=project.palette[i];
    const previous=indexed?.hex.toLowerCase()===hex?indexed:project.palette.find(c=>c.hex.toLowerCase()===hex);
    return previous?{...previous,hex}:{id:`compiled-${i}-${hex.slice(1)}`,hex,name:`Hilo ${i+1}`};
  });
  const same=sameSize(project,cols,rows);
  const progress=same?project.progress:{...project.progress,position:0,trail:undefined};
  // Threads changed by hand are still the person's while the compilation reuses them.
  const kept=project.pattern?.paletteEdited&&!buildsPalette(used,project.palette.length);
  return {...project,settings:settingsAfterCompile(project),palette,pattern:{cols,rows,cells:result.cells,madeFor:patternShape(project.settings),madeWith:inputMarks(project),...(kept?{paletteEdited:true}:{})},progress,lineNotes:same?project.lineNotes:undefined};
}

export function patternShape({stitch,cols,rows,gaugeStitches,gaugeRows}: Settings): PatternShape {
  return {stitch,cols,rows,gaugeStitches,gaugeRows};
}
