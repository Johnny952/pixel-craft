import { createFileRoute, redirect } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Moon, Sun, Plus, CircleHelp } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { HelpDialog } from '@/components/crochet/HelpDialog';
import { IMAGE_HELP } from '@/components/crochet/help-text';
import { usePhone } from '@/hooks/use-phone';
import { useProject, type SaveStatus } from '@/hooks/use-project';
import { emptyProject } from '@/lib/crochet/defaults';
import { downloadUnreadable, exportProject, rememberStep } from '@/lib/crochet/storage';
import { IMAGE_STEPS, imageStep, type ImageStep } from '@/lib/crochet/routes';
import { readImport } from '@/lib/crochet/import-file';
import { MAX_NAME } from '@/lib/crochet/project-schema';
import { KnittingScreen } from '@/components/crochet/knitting/KnittingScreen';
import { ExportPdfButton } from '@/components/crochet/ExportPdfButton';
import { ExportPngButton } from '@/components/crochet/ExportPngButton';
import { importedProjectLink, storeImport } from '@/components/crochet/menu/open-work';
import { WorkShell } from '@/components/crochet/shell/WorkShell';
import { Sheet } from '@/components/crochet/shell/Sheet';
import { useSheet } from '@/components/crochet/shell/useSheet';
import { PhotoStep } from '@/components/crochet/image/PhotoStep';
import { SizeStep } from '@/components/crochet/image/SizeStep';
import { ColorsStep } from '@/components/crochet/image/ColorsStep';
import { RetouchStep } from '@/components/crochet/image/RetouchStep';
import { useRetouch } from '@/components/crochet/image/useRetouch';
import { UpdateNotice } from '@/components/crochet/image/UpdateNotice';
import { useAutoCompile } from '@/components/crochet/image/useAutoCompile';
import { PalettePanel } from '@/components/crochet/PalettePanel';
import { YarnPanel } from '@/components/crochet/YarnPanel';
import { useTheme } from '@/components/crochet/shell/useTheme';
import { useWorkGuard } from '@/components/crochet/shell/useWorkGuard';

export const Route=createFileRoute('/imagen')({
  validateSearch: (search: Record<string, unknown>): { paso?: ImageStep } => search['paso']===undefined?{}:{paso:imageStep(search['paso'])},
  // El router conserva en la dirección los valores que validateSearch descarta.
  beforeLoad: ({location})=>{
    const raw=(location.search as Record<string,unknown>)['paso'];
    if(raw!==undefined&&raw!==imageStep(raw))throw redirect({to:'/imagen',search:{paso:imageStep(raw)},replace:true});
  },
  head:()=>({meta:[{title:'Punto a Punto — Tu taller de crochet'},{name:'description',content:'Transforma tus imágenes en patrones de crochet, personaliza tus hilos y sigue tu tejido punto a punto. Todo queda en tu dispositivo.'},{property:'og:title',content:'Punto a Punto — Tu taller de crochet'},{property:'og:description',content:'Diseña, compila y teje patrones de crochet con tus imágenes y colores.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),
  component:Index,
});
const STEP_LABELS:Record<ImageStep,string>={foto:'Foto',medidas:'Tamaño y puntada',colores:'Colores',retoques:'Retoques',tejer:'Tejer'};
const saveLabels:Record<SaveStatus,string>={idle:'Local',saving:'Guardando…',saved:'Guardado',error:'No se pudo guardar',blocked:'Sin guardar'};
function Index(){
  const {id,project,update,create,flush,saved,loaded,choosing,unreadable,discardUnreadable}=useProject();
  const search=Route.useSearch(); const navigate=Route.useNavigate();
  const paso=search.paso;
  const step:ImageStep=paso??'foto';
  const setStep=(next:ImageStep)=>{void navigate({search:{paso:next},replace:true});};
  // Sin paso en la dirección no se ha cambiado de paso: no hay nada que recordar.
  useEffect(()=>{if(loaded&&!choosing&&paso)void rememberStep(id,paso).catch(()=>{});},[loaded,choosing,id,paso]);
  const {dark,toggle}=useTheme();
  const [help,setHelp]=useState(false);
  const phone=usePhone();
  const input=useRef<HTMLInputElement>(null);
  const more=useSheet('mas');
  const switching=useRef(false);
  // El deshacer de los retoques vive en la ruta: sobrevive al cambiar de paso.
  const retouch=useRetouch({project,update});
  useEffect(()=>{retouch.clear();},[id,retouch.clear]);
  // The thread in hand, shared by the desktop palette and the brush of Retoques.
  const [yarn,setYarn]=useState<string|null>(null);
  // Un solo cálculo para toda la ruta: cada paso muestra su aviso.
  const compile=useAutoCompile({project,update,active:loaded&&!choosing&&(step==='colores'||step==='retoques'||step==='tejer'),onReplaced:retouch.clear,hold:step==='retoques'&&retouch.canRedo});
  // The links to the fabrics and the back button also save first.
  const {leave}=useWorkGuard({name:project.name,flush});
  const newProject=()=>leave(async()=>{
    await create(emptyProject());
    setStep('foto');toast.success('Proyecto nuevo creado');
  },'No se pudo crear el proyecto. Sigues en el anterior.');
  const openFile=async(file:File)=>{
    let imported:Awaited<ReturnType<typeof readImport>>;
    try{imported=await readImport(file);}catch{toast.error('El archivo no es un proyecto válido.');return;}
    if(imported.kind==='fabric'){await openOtherMode(imported);return;}
    const p=imported.project;
    await leave(async()=>{await create(p);await navigate({...importedProjectLink(p),replace:true});toast.success('Proyecto importado');},'No se pudo guardar el proyecto importado. Sigues en el anterior.');
  };
  // Un tejido se abre en su modo, una vez guardado lo que hay aquí.
  const openOtherMode=async(found:Awaited<ReturnType<typeof readImport>>)=>{
    if(switching.current)return;
    switching.current=true;
    try{
      if(!await flush()){toast.error(`No se pudo guardar «${project.name}». El tejido no se abrió.`);return;}
      await navigate(await storeImport(found));
    }catch{toast.error('No se pudo guardar el tejido. Inténtalo de nuevo.');}
    finally{switching.current=false;}
  };
  const toMenu=()=>void leave(async()=>{await navigate({to:'/',ignoreBlocker:true});},'No se pudo volver al menú. Inténtalo de nuevo.');
  const discard=async()=>{
    if(!window.confirm('¿Descartar el proyecto que no se pudo leer? Se borrará de este navegador y no se podrá recuperar.'))return;
    try{await discardUnreadable();}catch{toast.error('No se pudo descartar. Inténtalo de nuevo.');}
  };
  // Se ven en las dos pantallas: en el taller y al tejer.
  const alerts=<>
    {unreadable.length>0&&<div className="work-alert" role="alert"><p><strong>Un proyecto guardado no se pudo leer.</strong> Lo apartamos para no sobrescribirlo. Descarga una copia antes de descartarlo.</p><div><Button variant="outline" size="sm" onClick={()=>downloadUnreadable(unreadable)}>Descargar copia</Button><Button variant="ghost" size="sm" onClick={()=>void discard()}>Descartar</Button></div></div>}
    {saved==='blocked'&&<div className="work-alert" role="alert"><p><strong>Tus cambios no se están guardando.</strong> No pudimos abrir el almacenamiento de este navegador. Exporta el proyecto antes de cerrar y recarga la página para volver a intentarlo.</p></div>}
  </>;
  // Lo de «⋯», igual en todos los pasos; lo que cambia de proyecto solo mientras se diseña.
  const tools=(close:(after?:()=>void)=>void,designing:boolean)=><>
    <label>Nombre del proyecto<input className="field" maxLength={MAX_NAME} value={project.name} onChange={e=>update(p=>({...p,name:e.target.value}))}/></label>
    <p className="save-status">{saveLabels[saved]} · Solo en tu dispositivo</p>
    {designing&&<>
      <Button variant="outline" onClick={()=>close(()=>void newProject())}><Plus/>Nuevo</Button>
      {/* El selector se abre aún dentro del toque: después de cerrar, el navegador lo negaría. */}
      <Button variant="outline" onClick={()=>{input.current?.click();close();}}><FolderOpen/>Importar</Button>
    </>}
    <Button variant="outline" onClick={()=>exportProject(project)}><Download/>Exportar proyecto</Button>
    <ExportPdfButton project={project}/>
    <ExportPngButton project={project}/>
    <Button variant="outline" onClick={toggle}>{dark?<Sun/>:<Moon/>}{dark?'Modo claro':'Modo oscuro'}</Button>
    <Button variant="outline" onClick={()=>close(()=>setHelp(true))}><CircleHelp/>Ayuda</Button>
    {designing&&<Button variant="outline" onClick={()=>close(()=>void navigate({to:'/tejidos'}))}>Tejidos</Button>}
  </>;
  const helpDialog=<HelpDialog open={help} onOpenChange={setHelp} title="Tu taller, punto a punto" description="Tus proyectos se guardan solos en este navegador." parts={IMAGE_HELP}/>;
  if(loaded&&step==='tejer')return <><KnittingScreen key={id} source={{kind:'image',project,update}} name={project.name} status={saved}
    onBack={toMenu} onDesign={()=>setStep('foto')}
    notice={<>{alerts}<UpdateNotice compile={compile}/></>}
    tools={close=>tools(close,false)}/>{helpDialog}</>;
  // Los demás pasos no tienen de qué partir hasta que haya una foto a la vista o un patrón.
  const bare=!project.layers.some(l=>l.visible)&&!project.pattern;
  // Estos pasos ocupan la pantalla entera: el dibujo arriba y sus ajustes abajo.
  const full=loaded&&step!=='tejer';
  // En el ordenador, la paleta y el hilo por color acompañan al dibujo.
  const beside=full&&!phone&&(step==='colores'||step==='retoques');
  const selected=Math.max(0,project.palette.findIndex(y=>y.id===yarn));
  return <WorkShell name={project.name} status={saved}
    onBack={toMenu}
    steps={IMAGE_STEPS.map(s=>({id:s,label:STEP_LABELS[s],...(bare&&s!=='foto'&&{disabled:'Primero elige una foto.'})}))} step={step} onStep={setStep} stepsLabel="Fases del proyecto"
    {...(full&&{onMore:more.show})}
    {...(full&&step==='retoques'&&{undo:{run:retouch.undo,can:retouch.canUndo},redo:{run:retouch.redo,can:retouch.canRedo}})}
    {...(beside&&{aside:<div className="yarn-aside">
      <PalettePanel project={project} update={update} record={retouch.record} selected={selected} onSelect={i=>setYarn(project.palette[i]?.id??null)}/>
      <YarnPanel project={project} update={update}/>
    </div>})}
    controls={null}
    canvas={full?<div className="photo-screen" key={`${id}-${dark?'dark':'light'}`}>{alerts}{step==='foto'?<PhotoStep project={project} update={update}/>:step==='medidas'?<SizeStep project={project} update={update}/>:step==='colores'?<ColorsStep project={project} update={update} record={retouch.record} compile={compile}/>:<RetouchStep project={project} retouch={retouch} yarn={[yarn,setYarn]}><UpdateNotice compile={compile}/></RetouchStep>}</div>:<div className="photo-screen">{alerts}<div className="loading-project">Abriendo tu taller…</div></div>}>
    <input type="file" ref={input} accept=".json,application/json" hidden onChange={async e=>{const f=e.target.files?.[0];if(!f)return;const field=e.target;await openFile(f);field.value='';}}/>
    <Sheet title="Más" open={full&&more.open} onClose={()=>more.close()}>
      <div className="knit-sheet">{tools(more.close,true)}</div>
    </Sheet>
    {helpDialog}
  </WorkShell>;
}
