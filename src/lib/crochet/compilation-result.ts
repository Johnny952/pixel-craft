import { buildsPalette, type CompileResult } from './pipeline';
import type { CompileOptions, PatternShape, Project, Settings } from './types';
import { rgbToHex } from './color';
import { physicalDimensions } from './stitches';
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

/** Everything a compilation depends on; the yarn estimate is not part of it. */
export function compilationInputs(p:Project) {
  return JSON.stringify([{...p.settings,yarn:undefined},p.layers,p.compile,p.palette]);
}

export function patternShape({stitch,cols,rows,gaugeStitches,gaugeRows}: Settings): PatternShape {
  return {stitch,cols,rows,gaugeStitches,gaugeRows};
}

/** What changed in the settings since the pattern was compiled, worded for the user, or null if it still matches. */
export function outdatedPattern({pattern,settings}: Project): string | null {
  if(!pattern)return null;
  const made=pattern.madeFor;
  if(!made){
    const size=physicalDimensions(settings);
    return size.cols===pattern.cols&&size.rows===pattern.rows?null:'la puntada o el tamaño';
  }
  const changes:string[]=[];
  if(made.stitch!==settings.stitch)changes.push('la puntada');
  else if(made.stitch==='custom'&&(made.gaugeStitches!==settings.gaugeStitches||made.gaugeRows!==settings.gaugeRows))changes.push('el calibre');
  if(made.cols!==settings.cols||made.rows!==settings.rows)changes.push('el tamaño');
  return changes.length?changes.join(' y '):null;
}
