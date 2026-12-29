import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Library, Moon, Sun, Plus, ChevronRight, Flower2, Check, WandSparkles, ShieldCheck, CircleHelp, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useProject, type SaveStatus } from '@/hooks/use-project';
import { defaultProject, emptyProject } from '@/lib/crochet/defaults';
import { addImage } from '@/lib/crochet/layers';
import { downloadUnreadable, exportProject, rememberStep, type ProjectSummary } from '@/lib/crochet/storage';
import { imageStep, type ImageStep } from '@/lib/crochet/routes';
import { readImport } from '@/lib/crochet/import-file';
import { MAX_NAME } from '@/lib/crochet/project-schema';
import { SetupPanel } from '@/components/crochet/SetupPanel';
import { Composer } from '@/components/crochet/Composer';
import { Compiler } from '@/components/crochet/Compiler';
import { KnittingScreen } from '@/components/crochet/knitting/KnittingScreen';
import { ExportPdfButton } from '@/components/crochet/ExportPdfButton';
import { ExportPngButton } from '@/components/crochet/ExportPngButton';
import { ProjectsDialog } from '@/components/crochet/ProjectsDialog';
import { Welcome } from '@/components/crochet/Welcome';
import { storeImport } from '@/components/crochet/menu/open-work';
import { readPhotos } from '@/components/crochet/read-photos';
import { OutdatedNotice } from '@/components/crochet/OutdatedNotice';
import { ScrollBox } from '@/components/crochet/shell/ScrollBox';
import { WorkShell } from '@/components/crochet/shell/WorkShell';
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
// Hasta que cada paso tenga su pantalla, Diseñar y Compilar agrupan dos cada uno.
const STAGE_OF:Record<ImageStep,number>={foto:0,medidas:0,colores:1,retoques:1,tejer:2};
const STAGE_STEP:ImageStep[]=['foto','colores','tejer'];
const stages=[{label:'Diseñar',detail:'Lienzo y puntada'},{label:'Compilar',detail:'Patrón y colores'},{label:'Tejer',detail:'Tu progreso'}];
const saveLabels:Record<SaveStatus,string>={idle:'Local',saving:'Guardando…',saved:'Guardado',error:'No se pudo guardar',blocked:'Sin guardar'};
function Index(){
  const {id,project,update,create,open,flush,saved,loaded,choosing,unreadable,discardUnreadable}=useProject();
  const search=Route.useSearch(); const navigate=Route.useNavigate();
  const paso=search.paso;
  const stage=STAGE_OF[paso??'foto'];
  const setStage=(next:number)=>{void navigate({search:{paso:STAGE_STEP[next]!},replace:true});};
  // Sin paso en la dirección no se ha cambiado de paso: no hay nada que recordar.
  useEffect(()=>{if(loaded&&!choosing&&paso)void rememberStep(id,paso).catch(()=>{});},[loaded,choosing,id,paso]);
  const {dark,toggle}=useTheme();
  const [help,setHelp]=useState(false),[library,setLibrary]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  const switching=useRef(false);
  // The links to the fabrics and the back button also save first.
  const {leave}=useWorkGuard({name:project.name,flush});
  const newProject=()=>leave(async()=>{
    await create(emptyProject());
    setStage(0);toast.success('Proyecto nuevo creado');
  },'No se pudo crear el proyecto. Sigues en el anterior.');
  const startExample=()=>leave(async()=>{await create(defaultProject());setStage(0);},'No se pudo guardar el ejemplo. Inténtalo de nuevo.');
  const startPhotos=(files:File[])=>{setStage(0);return readPhotos(files,project.settings,0,layer=>update(p=>addImage(p,layer)));};
  const openFile=async(file:File)=>{
    let imported:Awaited<ReturnType<typeof readImport>>;
    try{imported=await readImport(file);}catch{toast.error('El archivo no es un proyecto válido.');return;}
    if(imported.kind==='fabric'){await openOtherMode(imported);return;}
    const p=imported.project;
    await leave(async()=>{await create(p);setStage(0);toast.success('Proyecto importado');},'No se pudo guardar el proyecto importado. Sigues en el anterior.');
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
  const openSaved=(p:ProjectSummary)=>leave(async()=>{
    if(await open(p.id))setLibrary(false);
    else toast.error(`No se pudo abrir «${p.name}».`);
  },`No se pudo abrir «${p.name}». Inténtalo de nuevo.`);
  const discard=async()=>{
    if(!window.confirm('¿Descartar el proyecto que no se pudo leer? Se borrará de este navegador y no se podrá recuperar.'))return;
    try{await discardUnreadable();}catch{toast.error('No se pudo descartar. Inténtalo de nuevo.');}
  };
  // Se ven en las dos pantallas: en el taller y al tejer.
  const alerts=<>
    {unreadable.length>0&&<div className="work-alert" role="alert"><p><strong>Un proyecto guardado no se pudo leer.</strong> Lo apartamos para no sobrescribirlo. Descarga una copia antes de descartarlo.</p><div><Button variant="outline" size="sm" onClick={()=>downloadUnreadable(unreadable)}>Descargar copia</Button><Button variant="ghost" size="sm" onClick={()=>void discard()}>Descartar</Button></div></div>}
    {saved==='blocked'&&<div className="work-alert" role="alert"><p><strong>Tus cambios no se están guardando.</strong> No pudimos abrir el almacenamiento de este navegador. Exporta el proyecto antes de cerrar y recarga la página para volver a intentarlo.</p></div>}
  </>;
  if(loaded&&!choosing&&stage===2)return <KnittingScreen key={`${id}-${dark?'dark':'light'}`} source={{kind:'image',project,update}} name={project.name} status={saved}
    onBack={toMenu} onDesign={()=>setStage(0)}
    notice={<>{alerts}<OutdatedNotice project={project} onCompile={()=>setStage(1)}/></>}/>;
  return <WorkShell name={choosing?'Punto a Punto':project.name} status={saved}
    onBack={toMenu}
    steps={choosing?undefined:stages.map((s,i)=>({id:String(i),label:s.label}))} step={String(stage)} onStep={id=>setStage(Number(id))} stepsLabel="Fases del proyecto"
    controls={null}
    canvas={<ScrollBox view={`${id}:${choosing?'choosing':stage}`}>
    <div className="app-header"><Link to="/" className="brand"><span className="brand-symbol"><Flower2 strokeWidth={1.4}/></span><span>Punto a Punto<small>TU TALLER DE CROCHET</small></span></Link><div className="header-actions"><Button asChild variant="ghost" size="sm"><Link to="/tejidos">Tejidos</Link></Button><span className="local-tag"><ShieldCheck/>Solo en tu dispositivo</span><Button variant="ghost" size="icon" title={dark?'Modo claro':'Modo oscuro'} aria-label={dark?'Modo claro':'Modo oscuro'} onClick={toggle}>{dark?<Sun/>:<Moon/>}</Button><Button variant="ghost" size="icon" title="Ayuda" aria-label="Ayuda" onClick={()=>setHelp(true)}><CircleHelp/></Button></div></div>
    <div className="project-bar">{!choosing&&<div className="project-title"><span className="label-xs">MI PROYECTO</span><input aria-label="Nombre del proyecto" maxLength={MAX_NAME} value={project.name} onChange={e=>update(p=>({...p,name:e.target.value}))}/><span className="save-status">{saved==='saved'?<Check/>:<span className="save-dot"/>}{saveLabels[saved]}</span></div>}<div className="project-actions"><Button variant="ghost" size="sm" disabled={!loaded} onClick={()=>void newProject()}><Plus/>Nuevo</Button><Button variant="outline" size="sm" disabled={!loaded} onClick={()=>setLibrary(true)}><Library/><span>Mis proyectos</span></Button><Button variant="outline" size="sm" disabled={!loaded} onClick={()=>input.current?.click()}><FolderOpen/><span>Importar</span></Button>{!choosing&&<><Button variant="outline" size="sm" onClick={()=>exportProject(project)}><Download/><span>Exportar proyecto</span></Button><ExportPdfButton project={project}/><ExportPngButton project={project}/></>}<input type="file" ref={input} accept=".json,application/json" hidden onChange={async e=>{const f=e.target.files?.[0];if(!f)return;const field=e.target;await openFile(f);field.value='';}}/></div></div>
    {alerts}
    {!choosing&&<p className="step-hint">{stages[stage]!.detail}</p>}
    {loaded&&!choosing&&stage===1&&<OutdatedNotice project={project}/>}
    <main className="studio-main" key={`${id}-${dark?'dark':'light'}`}>{!loaded?<div className="loading-project">Abriendo tu taller…</div>:choosing?<Welcome onPhotos={startPhotos} onExample={startExample} onFabric={()=>void navigate({to:'/tejidos'})}/>:stage===0?<div className="design-layout"><aside className="studio-sidebar design-settings"><SetupPanel settings={project.settings} onChange={s=>update(p=>({...p,settings:s}))}/><div className="design-note"><Flower2/><strong>Cada punto, una posibilidad.</strong><span>{project.settings.cols} × {project.settings.rows} · {project.settings.cols*project.settings.rows} puntos</span></div><Button className="w-full" onClick={()=>setStage(1)}><WandSparkles/>Continuar a compilar<ChevronRight/></Button></aside><Composer settings={project.settings} layers={project.layers} background={project.compile.background} onLayers={fn=>update(p=>({...p,layers:fn(p.layers)}))} onAddImage={layer=>update(p=>addImage(p,layer))}/></div>:<Compiler project={project} update={update}/>}</main>
    <footer className="app-footer"><span><ShieldCheck/>Tus imágenes y tu progreso se quedan contigo.</span><span>Una imagen. Muchos puntos. Algo tuyo.</span><span>Hecho para crear, punto a punto.<Flower2/></span></footer>
    </ScrollBox>}>
    <ProjectsDialog open={library} onOpenChange={setLibrary} currentId={id} flush={flush} onOpenProject={openSaved}/>
    <Dialog open={help} onOpenChange={setHelp}><DialogContent className="help-dialog"><DialogHeader><DialogTitle>Tu taller, punto a punto</DialogTitle><DialogDescription>Tus proyectos se guardan automáticamente en este navegador.</DialogDescription></DialogHeader><div className="help-content"><p><b>Diseñar.</b> Sube imágenes y arrástralas sobre el lienzo. Selecciona una capa para recortarla o transformarla. Usa la rueda para acercarte y arrastra el fondo para mover la vista.</p><p><b>Compilar.</b> Ajusta la imagen y compila el patrón. El pincel, el borrador, el bote y el cuentagotas te permiten retocar los puntos, y «Limpiar puntos sueltos» quita los que quedaron aislados.</p><p><b>Tejer.</b> Avanza por filas, columnas o grupos. Las flechas y la barra espaciadora también avanzan el tejido. Con “Empezar” mides el tiempo que le dedicas.</p><p><b>Mis proyectos.</b> Empieza o importa otro patrón sin perder el actual y vuelve a cualquiera cuando quieras.</p><p><b>Sin conexión.</b> Después de abrirla una vez con internet, la app funciona sin él. Para tenerla a mano en el móvil, elige «Instalar app» o «Añadir a pantalla de inicio» en el menú del navegador.</p><p><b>Lleva tu proyecto.</b> Exporta un archivo JSON para conservar otra copia o retomarlo en otro dispositivo.</p><p><b>Imprime tu patrón.</b> Descárgalo en PDF con el gráfico, los hilos y las instrucciones escritas para tejer sin la app, o en PNG para compartir el gráfico y verlo en el móvil.</p></div></DialogContent></Dialog>
  </WorkShell>;
}
