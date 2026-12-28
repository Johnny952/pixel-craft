import { useState, useEffect } from 'react';
import { Plus, Merge, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Project } from '@/lib/crochet/types';
import type { Updater } from '@/hooks/use-project';
import { uid } from '@/lib/crochet/defaults';
import { removeColor, colorCounts } from '@/lib/crochet/reading';
import { hexToRgb, colorDist } from '@/lib/crochet/color';

export function PalettePanel({project,update,selected,onSelect}: {project:Project;update:Updater;selected:number;onSelect:(i:number)=>void}) {
  const [mergeInto,setMergeInto]=useState(0);
  const counts=project.pattern?colorCounts(project.pattern,project.palette.length):[];
  const change=(i:number,p:Partial<Project['palette'][number]>)=>update(old=>({...old,palette:old.palette.map((c,j)=>i===j?{...c,...p}:c)}));
  const remove=(index:number,into?:number)=>{
    if(project.palette.length<2)return;
    let target=into;
    if(target===undefined){let best=Infinity;project.palette.forEach((c,i)=>{const source=project.palette[index];if(i===index||!source)return;const d=colorDist(hexToRgb(source.hex),hexToRgb(c.hex));if(d<best){best=d;target=i;}});}
    if(target===undefined||target===index)return;
    const actual=target;
    update(p=>({...p,palette:p.palette.filter((_,i)=>i!==index),pattern:p.pattern?{...p.pattern,cells:removeColor(p.pattern.cells,index,actual)}:null}));
    onSelect(0);
  };
  return <section className="palette-section">
    <div className="section-heading"><h3>Paleta de hilos</h3><span className="text-xs text-muted-foreground">{project.palette.length} colores</span></div>
    <div className="palette-list">{project.palette.map((c,i)=><div className={`palette-row ${selected===i?'is-selected':''}`} key={c.id}>
      <Button variant="ghost" size="icon" aria-label={`Seleccionar ${c.name}`} title={c.name} onClick={()=>onSelect(i)} className="palette-select"><span className="yarn-swatch" style={{backgroundColor:c.hex}}/></Button>
      <div className="min-w-0 flex-1"><input aria-label={`Nombre del color ${i+1}`} className="color-name" value={c.name} onChange={e=>change(i,{name:e.target.value})}/><div className="flex items-center gap-2"><HexField value={c.hex} label={`HEX del color ${i+1}`} onChange={hex=>change(i,{hex})}/><span className="text-xs text-muted-foreground">{counts[i]??0} pts</span></div></div>
      <label className="color-picker-label" title="Cambiar color"><input type="color" aria-label={`Cambiar ${c.name}`} value={c.hex} onChange={e=>change(i,{hex:e.target.value})}/></label>
      <Button variant="ghost" size="icon" title="Eliminar y reasignar al color más cercano" aria-label={`Eliminar ${c.name}`} disabled={project.palette.length<2} onClick={()=>remove(i)}><Trash2 className="h-3.5 w-3.5"/></Button>
    </div>)}</div>
    <Button variant="outline" className="w-full" disabled={project.palette.length>=32} onClick={()=>update(p=>({...p,palette:[...p.palette,{id:uid(),hex:'#688e75',name:`Hilo ${p.palette.length+1}`}]}))}><Plus/>Añadir color</Button>
    {project.palette.length>1&&<div className="mt-4 space-y-2"><span className="label-xs">Fusionar color seleccionado con</span><div className="flex gap-2"><select aria-label="Color de destino" className="field" value={mergeInto} onChange={e=>setMergeInto(Number(e.target.value))}>{project.palette.map((c,i)=><option key={c.id} value={i}>{c.name}</option>)}</select><Button variant="secondary" size="icon" title="Fusionar colores" aria-label="Fusionar colores" disabled={mergeInto===selected} onClick={()=>remove(selected,mergeInto)}><Merge/></Button></div></div>}
  </section>;
}

function HexField({value,label,onChange}: {value:string;label:string;onChange:(hex:string)=>void}) {
  const [draft,setDraft]=useState(value);useEffect(()=>setDraft(value),[value]);
  const commit=()=>{const hex=draft.startsWith('#')?draft:`#${draft}`;if(/^#[0-9a-f]{6}$/i.test(hex))onChange(hex);else setDraft(value);};
  return <input aria-label={label} className="color-hex" value={draft} maxLength={7} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>;
}
