import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { deleteProject, listProjects, type ProjectSummary } from '@/lib/crochet/storage';

const day=(time:number)=>new Date(time).toLocaleDateString('es',{day:'numeric',month:'short',year:'numeric'});

interface Props {
  open:boolean; onOpenChange:(open:boolean)=>void; currentId:string;
  /** Saves pending changes, so the list shows the open project as it is now. */
  flush:()=>Promise<boolean>;
  onOpenProject:(project:ProjectSummary)=>Promise<void>;
}

export function ProjectsDialog({open,onOpenChange,currentId,flush,onOpenProject}:Props){
  const [items,setItems]=useState<ProjectSummary[]|'loading'|'error'>('loading');
  const [busy,setBusy]=useState(false);
  const save=useRef(flush);save.current=flush;
  useEffect(()=>{
    if(!open)return;
    let cancelled=false;setItems('loading');
    save.current().then(listProjects).then(list=>{if(!cancelled)setItems(list);},()=>{if(!cancelled)setItems('error');});
    return()=>{cancelled=true;};
  },[open]);
  const run=async(action:()=>Promise<void>,failure:string)=>{
    setBusy(true);
    try{await action();setItems(await listProjects());}catch{toast.error(failure);}finally{setBusy(false);}
  };
  const remove=(p:ProjectSummary)=>{
    if(!window.confirm(`¿Eliminar «${p.name}»? Se borrará de este navegador y no se podrá recuperar. Si quieres conservar una copia, ábrelo y expórtalo antes.`))return;
    void run(()=>deleteProject(p.id),'No se pudo eliminar el proyecto. Inténtalo de nuevo.');
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent>
    <DialogHeader><DialogTitle>Mis proyectos</DialogTitle><DialogDescription>Están guardados en este navegador. Exporta los que quieras llevar a otro dispositivo.</DialogDescription></DialogHeader>
    {items==='loading'?<p className="project-list-note">Buscando tus proyectos…</p>
    :items==='error'?<p className="project-list-note" role="alert">No pudimos leer tus proyectos. Recarga la página para volver a intentarlo.</p>
    :items.length===0?<p className="project-list-note">Todavía no hay proyectos guardados. El tuyo aparecerá aquí en cuanto hagas un cambio.</p>
    :<ul className="project-list">{items.map(p=><li key={p.id}>
      <div><strong>{p.name||'Sin nombre'}</strong><small>{p.cols} × {p.rows} · {day(p.updated)}</small></div>
      {p.id===currentId?<span className="project-current">Abierto</span>:<>
        <Button variant="outline" size="sm" disabled={busy} aria-label={`Abrir ${p.name||'Sin nombre'}`} onClick={()=>void run(()=>onOpenProject(p),'No pudimos leer tus proyectos. Inténtalo de nuevo.')}>Abrir</Button>
        <Button variant="ghost" size="icon" disabled={busy} title="Eliminar" aria-label={`Eliminar ${p.name||'Sin nombre'}`} onClick={()=>remove(p)}><Trash2/></Button>
      </>}
    </li>)}</ul>}
  </DialogContent></Dialog>;
}
