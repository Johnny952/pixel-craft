import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, Bookmark, CircleCheck, MoveRight, Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Corner, LineNote, Project, Progress } from '@/lib/crochet/types';
import type { Updater } from '@/hooks/use-project';
import { useWakeLock } from '@/hooks/use-wake-lock';
import { useStopwatch } from '@/hooks/use-stopwatch';
import { buildLines, moveProgress, currentBlock, lineIndexAt, lineDirection, runs, describeRuns, colorCounts, rowOrigin, colOrigin, cornerFrom, type RowOrigin, type ColOrigin } from '@/lib/crochet/reading';
import { lineKey, notedLines, setLineNote, MAX_NOTE } from '@/lib/crochet/line-notes';
import { physicalRatio } from '@/lib/crochet/stitches';
import { PatternCanvas } from './PatternCanvas';
import { Field, NativeSelect } from './ui';

export function Tracker({project,update}: {project:Project;update:Updater}) {
  const pattern=project.pattern;
  const settings={...project.settings,cols:pattern?.cols??project.settings.cols,rows:pattern?.rows??project.settings.rows};
  const L=useMemo(()=>buildLines(settings,project.progress.mode),[settings.cols,settings.rows,settings.reading,settings.start,project.progress.mode]);
  const progress=project.progress;
  // Any change made by hand starts a new trail: "Anterior" only undoes advances made since then.
  const set=(patch:Partial<Progress>)=>update(p=>({...p,progress:{...p.progress,...patch,trail:undefined}}));
  const setStart=(start:Corner)=>update(p=>({...p,settings:{...p.settings,start},progress:{...p.progress,trail:undefined}}));
  const fromRow=rowOrigin(settings.start),fromCol=colOrigin(settings.start);
  const move=useCallback((dir:1|-1)=>update(p=>({...p,progress:moveProgress(L,p.progress,dir)})),[L,update]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return;if(e.key===' '&&e.target instanceof Element&&e.target.closest('button,a,[role="button"]'))return;if(['ArrowRight','ArrowDown',' '].includes(e.key)){e.preventDefault();move(1);}else if(['ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();move(-1);}};
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[move]);
  const unfinished=!!pattern&&progress.position<L.order.length;
  const awake=useWakeLock(unfinished);
  const [timing,setTiming]=useState(false);
  const running=timing&&unfinished;
  const worked=(project.workedSeconds??0)+useStopwatch(running,s=>update(p=>({...p,workedSeconds:(p.workedSeconds??0)+s})));
  if(!pattern)return <div className="empty-pattern"><h2>Tu tejido empieza con un patrón</h2><p className="text-muted-foreground">Compila tu composición antes de empezar.</p></div>;
  const total=L.order.length,pos=Math.min(total,progress.position);
  const active=currentBlock(L,{...progress,position:pos});
  const completed=new Set(L.order.slice(0,pos));
  const li=lineIndexAt(L,pos),line=L.lines[li]??[];
  const direction=lineDirection(line,pattern.cols);
  const label=progress.mode==='col'?'Columna':settings.reading==='diagonal'?'Diagonal':'Fila';
  const rs=runs(pattern.cells,line);
  const counts=colorCounts(pattern,project.palette.length);
  const percent=Math.round(pos/total*100);
  const key=lineKey(settings,progress.mode,line),note=project.lineNotes?.[key],done=pos===total;
  const annotate=(patch:LineNote)=>update(p=>({...p,lineNotes:setLineNote(p.lineNotes,key,patch)}));
  const noted=notedLines(project.lineNotes,settings,progress.mode,L);
  const at=(i:number)=>L.lines[i]?.[0]??0,rowOf=(i:number)=>Math.floor(at(i)/settings.cols),colOf=(i:number)=>at(i)%settings.cols;
  const marks=progress.mode==='col'?{col:done?undefined:colOf(li),cols:noted.map(n=>colOf(n.line))}
    :settings.reading==='diagonal'?{}:{row:done?undefined:rowOf(li),rows:noted.map(n=>rowOf(n.line))};
  return <div className="studio-grid tracker-grid">
    <aside className="studio-sidebar space-y-5">
      <div className="section-heading"><h3>Tu sesión de tejido</h3><CircleCheck className="text-primary h-4 w-4"/></div>
      <Field label="Modo de avance"><NativeSelect value={progress.mode} onChange={v=>set({mode:v})} options={[{value:'row',label:'Por fila'},{value:'col',label:'Por columna'},{value:'stitch',label:'Por grupo de puntos'}]}/></Field>
      <Field label="Orden de las filas"><NativeSelect<RowOrigin> value={fromRow} onChange={v=>setStart(cornerFrom(v,fromCol))} options={[{value:'b',label:'De abajo hacia arriba'},{value:'t',label:'De arriba hacia abajo'}]}/></Field>
      <Field label="Orden de las columnas" hint={pos>0?'Al cambiar el orden se conserva la cantidad de puntos hechos, pero contada desde el nuevo inicio.':''}><NativeSelect<ColOrigin> value={fromCol} onChange={v=>setStart(cornerFrom(fromRow,v))} options={[{value:'r',label:'De derecha a izquierda'},{value:'l',label:'De izquierda a derecha'}]}/></Field>
      {progress.mode==='stitch'&&<><Field label="Tamaño del salto"><div className="jump-controls">{[1,3,5,10].map(n=><Button key={n} variant={progress.step===n?'default':'outline'} size="sm" onClick={()=>set({step:n})}>{n}</Button>)}</div></Field><Field label="Salto personalizado"><input aria-label="Salto personalizado" className="field" type="number" min={1} max={total} value={progress.step} onChange={e=>set({step:Math.max(1,Math.min(total,Math.round(Number(e.target.value)||1)))})}/></Field></>}
      <div className="tracker-progress"><div className="flex justify-between items-baseline"><span className="label-xs">Progreso del tejido</span><strong>{percent}%</strong></div><progress value={pos} max={total}/><p>{pos.toLocaleString('es')} de {total.toLocaleString('es')} puntos</p>{awake&&<p>La pantalla seguirá encendida mientras tejes.</p>}</div>
      <div className="tracker-time"><span className="label-xs">Tiempo de tejido</span><strong role="timer" aria-label="Tiempo de tejido">{clock(worked)}</strong>
        <div>{!done&&<Button variant={running?'default':'outline'} size="sm" onClick={e=>{setTiming(!timing);if(e.detail>0)e.currentTarget.blur();/* so that Space keeps advancing */}}>{running?<Pause/>:<Play/>}{running?'Pausar':'Empezar'}</Button>}
        {!running&&worked>0&&<Button variant="ghost" size="sm" className="text-muted-foreground" onClick={()=>{if(window.confirm('¿Poner a cero el tiempo de tejido?'))update(p=>({...p,workedSeconds:undefined}));}}><RotateCcw/>Poner a cero</Button>}</div>
      </div>
      <div className="tracker-position"><span className="label-xs">{label} activa</span><div><strong>{pos===total?'✓':li+1}</strong><span className="direction-arrow">{direction}</span></div><span className="text-xs text-muted-foreground">de {L.lines.length} {label.toLowerCase()}s</span></div>
      <div className="space-y-3"><Field label={`Ir a ${label.toLowerCase()}`}><LineField label={`Ir a ${label.toLowerCase()}`} line={li} count={L.lines.length} onGo={i=>set({position:L.starts[i]??0})}/></Field><Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={()=>{if(window.confirm('¿Reiniciar el progreso del tejido?'))set({position:0});}}><RotateCcw/>Reiniciar progreso</Button></div>
    </aside>
    <div className="studio-center">
      <div className="editor-toolbar"><span className="flex items-center gap-2 text-sm font-medium"><span className="live-dot"/>{pos===total?'Tejido completado':`${label} ${li+1}`} <span className="text-muted-foreground">{direction}</span></span><span className="text-xs text-muted-foreground">{settings.reading==='zigzag'?'Ida y vuelta':settings.reading==='linear'?'Lectura lineal':'Lectura diagonal'}</span></div>
      <PatternCanvas pattern={pattern} palette={project.palette} ratio={physicalRatio(project.settings)} active={active} completed={completed} start={settings.start} marks={marks}/>
      <div className="reading-strip"><span className="label-xs">{pos===total?'¡Lo hiciste!':`${label} ${li+1} (${direction})`}</span><p>{pos===total?'Cada punto cuenta. Tu tejido está completo.':describeRuns(rs,project.palette)}</p>{!done&&note&&<p className="line-note"><Bookmark aria-label="Marcada" className={note.marked?'marked':'hidden'}/>{note.text??'Marcada'}</p>}</div>
      <div className="tracker-navigation"><Button variant="outline" size="lg" disabled={pos===0} onClick={()=>move(-1)}><ArrowLeft/>Anterior</Button><Button size="lg" disabled={pos===total} onClick={()=>move(1)}>{pos===total?<Check/>:<MoveRight/>}{pos===total?'Completado':progress.mode==='stitch'?`Siguientes ${progress.step} puntos`:`Siguiente ${label.toLowerCase()}`}</Button></div>
      <div className="line-notes">
        {!done&&<><div className="line-notes-head"><label htmlFor="line-note">Nota de la {label.toLowerCase()} {li+1}</label><Button variant={note?.marked?'default':'outline'} size="sm" aria-pressed={!!note?.marked} onClick={()=>annotate({marked:!note?.marked})}><Bookmark/>Marcar {label.toLowerCase()} {li+1}</Button></div>
        <textarea id="line-note" className="field" rows={2} maxLength={MAX_NOTE} placeholder="Por ejemplo: aumento al final" value={note?.text??''} onChange={e=>annotate({text:e.target.value})}/></>}
        {noted.length>0&&<ul aria-label="Notas y marcas">{noted.map(n=><li key={n.line}><button type="button" onClick={()=>set({position:L.starts[n.line]??0})}><Bookmark className={n.note.marked?'marked':undefined} aria-hidden="true"/><b>{label} {n.line+1}</b><span>{n.note.text??'Marcada'}</span></button></li>)}</ul>}
      </div>
    </div>
    <aside className="studio-sidebar right-sidebar"><div className="section-heading"><h3>Hilos del proyecto</h3><span className="text-xs text-muted-foreground">{project.palette.length}</span></div><div className="yarn-counts">{project.palette.map((c,i)=><div key={c.id} className="yarn-count-row"><span className="yarn-swatch" style={{backgroundColor:c.hex}}/><div><strong>{c.name}</strong><span>{Math.round((counts[i]??0)/total*100)}% del patrón</span></div><b>{(counts[i]??0).toLocaleString('es')}<span>puntos</span></b></div>)}</div><div className="current-runs"><span className="label-xs">Secuencia actual</span>{rs.map((run,i)=><div className="run-row" key={i}><span className="small-swatch" style={{backgroundColor:project.palette[run.color]?.hex??'transparent'}}/><span>{project.palette[run.color]?.name??'Vacío'}</span><b>× {run.count}</b></div>)}</div></aside>
  </div>;
}

const two=(n:number)=>String(n).padStart(2,'0');
/** 3725 → "1:02:05" */
const clock=(s:number)=>`${Math.floor(s/3600)}:${two(Math.floor(s/60)%60)}:${two(s%60)}`;

/** Moves the progress only when a complete number is confirmed, never while it is being typed. */
function LineField({label,line,count,onGo}: {label:string;line:number;count:number;onGo:(line:number)=>void}) {
  const [draft,setDraft]=useState<string|null>(null);
  const commit=()=>{
    const value=Number(draft);
    setDraft(null);
    if(!draft?.trim()||!Number.isFinite(value))return;
    const next=Math.max(0,Math.min(count-1,Math.round(value)-1));
    if(next!==line)onGo(next);
  };
  return <input aria-label={label} className="field" type="number" value={draft??line+1} min={1} max={count} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>;
}
