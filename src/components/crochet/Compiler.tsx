import { useEffect, useRef, useState } from 'react';
import { Brush, Eraser, PaintBucket, Pipette, SlidersHorizontal, Sparkles, Undo2, Redo2, Loader2, Grid3x3, WandSparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { Project, CompileOptions } from '@/lib/crochet/types';
import type { CompileResult } from '@/lib/crochet/pipeline';
import type { Updater } from '@/hooks/use-project';
import { worldSize, physicalDimensions, physicalRatio } from '@/lib/crochet/stitches';
import { rasterize } from '@/lib/crochet/render';
import { hexToRgb } from '@/lib/crochet/color';
import { applyCompilation, compilationInputs, compilationLoss } from '@/lib/crochet/compilation-result';
import { floodFill } from '@/lib/crochet/reading';
import { cleanStrays } from '@/lib/crochet/stray';
import { Field, SliderRow, NativeSelect, Section } from './ui';
import { PatternCanvas } from './PatternCanvas';
import { PalettePanel } from './PalettePanel';
import { YarnPanel } from './YarnPanel';

type Tool='pan'|'brush'|'erase'|'fill'|'pick';
type StraySize='1'|'2'|'3'|'4'|'6';
export function Compiler({project,update}: {project:Project;update:Updater}) {
  const worker=useRef<Worker|null>(null);
  const latest=useRef(project);latest.current=project;
  const [busy,setBusy]=useState(false);
  const [tool,setTool]=useState<Tool>('pan');
  const [color,setColor]=useState(0);
  const [grid,setGrid]=useState(true);
  const [straySize,setStraySize]=useState<StraySize>('1');
  const history=useRef<number[][]>([]),future=useRef<number[][]>([]);
  const [,redraw]=useState(0);
  // Undo buffers contain palette indices: they stay valid while the yarns keep their order, whatever their name or hex.
  const paletteOrder=JSON.stringify(project.palette.map(c=>c.id));
  useEffect(()=>{history.current=[];future.current=[];redraw(v=>v+1);},[paletteOrder]);
  useEffect(()=>{const w=new Worker(new URL('../../lib/crochet/compile.worker.ts',import.meta.url),{type:'module'});worker.current=w;return()=>{w.terminate();worker.current=null;};},[]);
  const set=<K extends keyof CompileOptions>(k:K,v:CompileOptions[K])=>update(p=>({...p,compile:{...p.compile,[k]:v}}));
  const compile=async()=>{
    const w=worker.current;if(!w||busy)return;
    if(!project.layers.some(l=>l.visible)){toast.error('Añade una imagen al lienzo antes de compilar.');return;}
    const dims=physicalDimensions(project.settings);
    const loss=compilationLoss(project,dims.cols,dims.rows);
    if(loss&&!window.confirm(`${loss}\n\n¿Compilar de todos modos?`))return;
    const snapshot=project;
    const inputKey=compilationInputs(snapshot);
    const unchanged=(p:Project)=>p.pattern===snapshot.pattern&&compilationInputs(p)===inputKey;
    setBusy(true);
    try{
      const size=worldSize(project.settings);
      const image=await rasterize(project.layers,size.width,size.height);
      w.onmessage=(e:MessageEvent<{result?:CompileResult;error?:string}>)=>{
        setBusy(false);
        if(e.data.error||!e.data.result){toast.error(e.data.error??'No se pudo compilar');return;}
        const result=e.data.result;
        if(!unchanged(latest.current)){toast.error('El patrón, los ajustes o los hilos cambiaron durante la compilación. Se conservó lo que tenías; vuelve a compilar si quieres aplicarla.');return;}
        try {
          const compiled=applyCompilation(latest.current,result,dims.cols,dims.rows);
          update(p=>unchanged(p)?{...p,palette:compiled.palette,pattern:compiled.pattern,progress:compiled.progress}:p);
        } catch {toast.error('No se pudo asociar el patrón con sus colores. Se conservó el patrón anterior.');return;}
        history.current=[];future.current=[];setColor(0);toast.success('Tu patrón está listo');
      };
      w.onerror=()=>{setBusy(false);toast.error('No se pudo procesar la imagen.');};
      w.postMessage({id:1,req:{w:image.width,h:image.height,rgba:image.data,cols:dims.cols,rows:dims.rows,opts:project.compile,palette:project.palette.map(c=>hexToRgb(c.hex))}},[image.data.buffer]);
    }catch{setBusy(false);toast.error('No se pudo leer alguna imagen.');}
  };
  const edit=(index:number)=>{
    if(!project.pattern)return;
    if(tool==='pick'){const k=project.pattern.cells[index];if(k!==undefined&&k>=0)setColor(k);setTool('brush');return;}
    if(!['brush','erase','fill'].includes(tool))return;
    const value=tool==='erase'?-1:Math.min(color,project.palette.length-1);
    update(p=>{if(!p.pattern||p.pattern.cells[index]===value)return p;history.current.push(p.pattern.cells);if(history.current.length>60)history.current.shift();future.current=[];const cells=tool==='fill'?floodFill(p.pattern,index,value):p.pattern.cells.map((c,i)=>i===index?value:c);return {...p,pattern:{...p.pattern,cells,edited:true}};});
  };
  const clean=()=>{
    const pattern=project.pattern;if(!pattern)return;
    const cells=cleanStrays(pattern,project.palette.map(c=>hexToRgb(c.hex)),Number(straySize));
    const changed=cells.filter((c,i)=>c!==pattern.cells[i]).length;
    if(!changed){toast.info('No hay puntos sueltos de ese tamaño.');return;}
    history.current.push(pattern.cells);if(history.current.length>60)history.current.shift();future.current=[];
    update(p=>p.pattern===pattern?{...p,pattern:{...pattern,cells,edited:true}}:p);
    toast.success(`Se cambió el color de ${changed.toLocaleString('es')} ${changed===1?'punto':'puntos'}`);
  };
  const undo=(reverse=false)=>{const source=reverse?future:history,target=reverse?history:future;const cells=source.current.pop();if(!cells||!project.pattern)return;target.current.push(project.pattern.cells);update(p=>({...p,pattern:p.pattern?{...p.pattern,cells}:null}));redraw(v=>v+1);};
  const o=project.compile;
  return <div className="studio-grid compiler-grid">
    <aside className="studio-sidebar space-y-5">
      <Section title="Ajustes de imagen" icon={<SlidersHorizontal className="h-4 w-4 text-primary"/>}>
        <SliderRow label="Brillo" value={o.brightness} min={-100} max={100} onChange={v=>set('brightness',v)}/>
        <SliderRow label="Contraste" value={o.contrast} min={-100} max={100} onChange={v=>set('contrast',v)}/>
        <SliderRow label="Saturación" value={o.saturation} min={-100} max={100} onChange={v=>set('saturation',v)}/>
        <SliderRow label="Nitidez" value={o.sharpen} min={0} max={200} onChange={v=>set('sharpen',v)} suffix="%"/>
        <SliderRow label="Suavizado bilateral" value={o.smoothing} min={0} max={10} onChange={v=>set('smoothing',v)}/>
        <SliderRow label="Posterización (0: sin filtro)" value={o.posterize} min={0} max={16} onChange={v=>set('posterize',v)}/>
      </Section>
      <Section title="Pixelado y color">
        <Field label="Muestreo"><NativeSelect value={o.resample} onChange={v=>set('resample',v)} options={[{value:'area',label:'Promedio por celda'},{value:'nearest',label:'Nearest Neighbor'},{value:'bilinear',label:'Bilinear'},{value:'lanczos',label:'Lanczos'}]}/></Field>
        <Field label="Reducción de paleta"><NativeSelect value={o.quantizer} onChange={v=>set('quantizer',v)} options={[{value:'kmeans',label:'K-Means'},{value:'median',label:'Median Cut'}]}/></Field>
        <SliderRow label="Colores" value={o.colors} min={2} max={32} onChange={v=>set('colors',v)}/>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={o.autoPalette} onChange={e=>set('autoPalette',e.target.checked)}/>Generar paleta automáticamente</label>
        <p className="text-xs text-muted-foreground">{o.autoPalette?'Se extraerán nuevos colores de la imagen.':project.palette.length?'Se conservarán tus hilos y cada punto usará el color más cercano.':'Sin hilos todavía: la primera compilación creará la paleta desde tu imagen.'}</p>
        <Field label="Dithering"><NativeSelect value={o.dither} onChange={v=>set('dither',v)} options={[{value:'none',label:'Sin tramado'},{value:'fs',label:'Floyd–Steinberg'},{value:'ordered',label:'Ordered (Bayer)'}]}/></Field>
        {o.dither!=='none'&&<SliderRow label="Intensidad" value={o.ditherStrength} min={0} max={100} suffix="%" onChange={v=>set('ditherStrength',v)}/>}
        <label className="flex items-center justify-between text-xs text-muted-foreground">Fondo<input aria-label="Color de fondo" type="color" value={o.background} onChange={e=>set('background',e.target.value)}/></label>
      </Section>
      <Button className="w-full" disabled={busy} onClick={compile}>{busy?<Loader2 className="animate-spin"/>:<Sparkles/>}{busy?'Compilando…':'Compilar patrón'}</Button>
      {project.pattern&&<Section title="Puntos sueltos" icon={<WandSparkles className="h-4 w-4 text-primary"/>}>
        <p className="text-xs text-muted-foreground">Da a los puntos aislados el color que más los rodea, para cambiar menos de hilo. Puedes deshacerlo.</p>
        <Field label="Tamaño máximo"><NativeSelect value={straySize} onChange={setStraySize} options={[{value:'1',label:'1 punto'},{value:'2',label:'Grupos de hasta 2'},{value:'3',label:'Grupos de hasta 3'},{value:'4',label:'Grupos de hasta 4'},{value:'6',label:'Grupos de hasta 6'}]}/></Field>
        <Button variant="outline" className="w-full" disabled={busy} onClick={clean}>Limpiar puntos sueltos</Button>
      </Section>}
    </aside>
    <div className="studio-center">
      <div className="editor-toolbar"><div className="flex items-center gap-1">
        {([{id:'pan',icon:SlidersHorizontal,label:'Explorar'},{id:'brush',icon:Brush,label:'Pincel'},{id:'erase',icon:Eraser,label:'Borrador'},{id:'fill',icon:PaintBucket,label:'Bote de pintura'},{id:'pick',icon:Pipette,label:'Cuentagotas'}] as const).map(t=><Button key={t.id} variant={tool===t.id?'secondary':'ghost'} size="icon" title={t.label} aria-label={t.label} aria-pressed={tool===t.id} onClick={()=>setTool(t.id)}><t.icon/></Button>)}
        <span className="toolbar-divider"/><Button variant="ghost" size="icon" aria-label="Deshacer" title="Deshacer" disabled={!history.current.length} onClick={()=>undo()}><Undo2/></Button><Button variant="ghost" size="icon" aria-label="Rehacer" title="Rehacer" disabled={!future.current.length} onClick={()=>undo(true)}><Redo2/></Button>
      </div><Button variant="ghost" size="icon" title="Mostrar cuadrícula" aria-label="Mostrar cuadrícula" aria-pressed={grid} onClick={()=>setGrid(v=>!v)}><Grid3x3/></Button></div>
      {project.pattern?<PatternCanvas pattern={project.pattern} palette={project.palette} ratio={physicalRatio(project.settings)} start={project.settings.start} showGrid={grid} {...(tool!=='pan'?{onCell:edit}:{})}/>:<div className="empty-pattern"><Sparkles/><h2>El próximo punto empieza aquí</h2><Button onClick={compile} disabled={busy}>Crear primer patrón</Button></div>}
      <div className="canvas-footer"><span>{project.pattern?.cols??project.settings.cols} × {project.pattern?.rows??project.settings.rows} puntos</span><span>{project.pattern?.cells.length.toLocaleString('es')} puntos en total</span></div>
    </div>
    <aside className="studio-sidebar right-sidebar"><PalettePanel project={project} update={update} selected={color} onSelect={setColor}/><YarnPanel project={project} update={update}/></aside>
  </div>;
}
