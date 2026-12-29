import { useCallback, useEffect, useRef } from 'react';
import { TransformWrapper, TransformComponent, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { LocateFixed, Minus, Plus, Scan } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PatternRulers, type RulerMarks } from './PatternRulers';
import { useFollowZoom, type Box } from './useFollow';
import { useGestures, type Point } from './image/gestures';
import { lineCells } from '@/lib/crochet/reading';
import { fitView } from './fit-view';
import { useThemeClass } from './shell/useTheme';
import type { Corner, Pattern, PaletteColor } from '@/lib/crochet/types';

/** Lo que hacen los dedos sobre el dibujo mientras hay una herramienta de pintar. */
export type Touch = {
  /** Arrastrar pinta; si no, solo cuenta el toque. */
  drag:boolean;
  tap(cell:number):void;
  start():void;
  over(cells:number[]):void;
  end():void;
  cancel():void;
};

const MAX_SCALE=12;

export function PatternCanvas({pattern,palette,ratio=1.15,onCell,active,completed,showGrid=true,start,marks,follow=false,fit=false,touch}: {
  pattern:Pattern; palette:PaletteColor[]; ratio?:number; onCell?:(i:number)=>void;
  active?:number[]; completed?:Set<number>; showGrid?:boolean; start:Corner; marks?:RulerMarks;
  /** El dibujo se mueve para tener a la vista las casillas de `active`. */
  follow?:boolean;
  /** Se ve entero, y se vuelve a encajar al cambiar de tamaño él o su caja. */
  fit?:boolean;
  /** Con él, un dedo pinta y dos mueven y acercan. */
  touch?:Touch|undefined;
}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const surface=useRef<HTMLDivElement>(null);
  const paint=useRef(false);
  const cw=10,ch=cw*ratio;
  let target:Box|null=null;
  if(active?.length){
    const xs=active.map(i=>i%pattern.cols),ys=active.map(i=>Math.floor(i/pattern.cols));
    const left=xs.reduce((a,b)=>Math.min(a,b)),top=ys.reduce((a,b)=>Math.min(a,b));
    target={x:left*cw,y:top*ch,width:(xs.reduce((a,b)=>Math.max(a,b))-left+1)*cw,height:(ys.reduce((a,b)=>Math.max(a,b))-top+1)*ch};
  }
  const camera=useFollowZoom({enabled:follow,target,stepKey:active?.join()??'',surfaceRef:surface,minScale:0.15});
  const zoom=useRef<ReactZoomPanPinchRef>(null);
  const width=pattern.cols*cw,height=pattern.rows*ch;
  const fitNow=useCallback(()=>{
    const box=zoom.current?.instance.wrapperComponent;
    if(!box?.clientWidth||!box.clientHeight)return;
    const view=fitView({width:box.clientWidth,height:box.clientHeight},{width,height});
    zoom.current!.setTransform(view.x,view.y,view.scale,0);
  },[width,height]);
  useEffect(()=>{
    const box=surface.current?.querySelector('.pattern-transform');
    if(!fit||!box||typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(()=>fitNow());
    observer.observe(box);
    return()=>observer.disconnect();
  },[fit,fitNow]);
  const theme=useThemeClass();
  useEffect(()=>{
    const canvas=ref.current; if(!canvas)return;
    canvas.width=pattern.cols*cw;canvas.height=pattern.rows*ch;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const css=getComputedStyle(document.documentElement);
    const blank=css.getPropertyValue('--pattern-empty').trim();
    const grid=css.getPropertyValue('--grid-line').trim();
    const ink=css.getPropertyValue('--foreground').trim();
    const paper=css.getPropertyValue('--background').trim();
    const live=active ? new Set(active):null;
    pattern.cells.forEach((k,i)=>{
      ctx.globalAlpha= live && !live.has(i) ? (completed?.has(i) ? 0.28 : 0.5):1;
      ctx.fillStyle=palette[k]?.hex ?? blank;
      ctx.fillRect(i%pattern.cols*cw,Math.floor(i/pattern.cols)*ch,cw,ch);
    });
    ctx.globalAlpha=1;
    if(showGrid){ctx.strokeStyle=grid;ctx.lineWidth=0.45;ctx.beginPath();for(let x=0;x<=pattern.cols;x++){ctx.moveTo(x*cw,0);ctx.lineTo(x*cw,canvas.height);}for(let y=0;y<=pattern.rows;y++){ctx.moveTo(0,y*ch);ctx.lineTo(canvas.width,y*ch);}ctx.stroke();}
    if(active?.length){
      for(const i of active){const x=i%pattern.cols*cw,y=Math.floor(i/pattern.cols)*ch;ctx.strokeStyle=paper;ctx.lineWidth=3;ctx.strokeRect(x+0.7,y+0.7,cw-1.4,ch-1.4);ctx.strokeStyle=ink;ctx.lineWidth=1.3;ctx.strokeRect(x+0.7,y+0.7,cw-1.4,ch-1.4);}
    }
  },[pattern,palette,ratio,active,completed,showGrid,theme]);
  const cell=(e:React.PointerEvent<HTMLCanvasElement>)=>{const c=ref.current;if(!c)return; const r=c.getBoundingClientRect();const x=Math.floor((e.clientX-r.left)/r.width*pattern.cols),y=Math.floor((e.clientY-r.top)/r.height*pattern.rows);if(x>=0&&x<pattern.cols&&y>=0&&y<pattern.rows)onCell?.(y*pattern.cols+x);};
  // Los dedos se miden desde el recuadro que no se transforma, así el pellizco no se persigue a sí mismo.
  const stroke=useRef<Point|null>(null);
  const units=(at:Point):Point=>{
    const box=zoom.current!.instance.wrapperComponent!.getBoundingClientRect(),r=ref.current!.getBoundingClientRect();
    return{x:(at.x+box.left-r.left)/r.width*pattern.cols,y:(at.y+box.top-r.top)/r.height*pattern.rows};
  };
  const gestures=useGestures({
    onDrag(dx,dy,at){
      if(!touch?.drag)return;
      if(!stroke.current){touch.start();stroke.current=units({x:at.x-dx,y:at.y-dy});}
      const to=units(at);
      touch.over(lineCells(pattern,stroke.current,to));
      stroke.current=to;
    },
    onDragEnd(){if(stroke.current){stroke.current=null;touch?.end();}},
    onCancel(){stroke.current=null;touch?.cancel();},
    onTap(at){const p=units(at);const [i]=lineCells(pattern,p,p);if(i!==undefined)touch?.tap(i);},
    onPinch(factor,at,dx,dy){
      const view=zoom.current;if(!view)return;
      const {scale,positionX,positionY}=view.instance.state;
      const next=Math.min(MAX_SCALE,Math.max(fit?0.02:0.15,scale*factor));
      // Lo que estaba bajo el punto medio de los dedos sigue debajo de él.
      view.setTransform(at.x-(at.x-dx-positionX)/scale*next,at.y-(at.y-dy-positionY)/scale*next,next,0);
    },
  });
  return <div className="pattern-surface" ref={surface}>
    <TransformWrapper ref={zoom} initialScale={0.72} minScale={fit?0.02:0.15} maxScale={MAX_SCALE} {...camera.wrapper} wheel={{step:0.07}} panning={{disabled:!!onCell||!!touch,velocityDisabled:follow}} pinch={{disabled:!!touch}} doubleClick={{disabled:true}}>
      {({zoomIn,zoomOut,centerView})=><>
        <div className="view-tools"><Button variant="secondary" size="icon" title="Alejar" aria-label="Alejar" onClick={()=>zoomOut()}><Minus/></Button><span className="view-label">Vista del patrón</span><Button variant="secondary" size="icon" title="Acercar" aria-label="Acercar" onClick={()=>zoomIn()}><Plus/></Button><Button variant="secondary" size="icon" title="Centrar patrón" aria-label="Centrar patrón" onClick={()=>{if(fit){fitNow();return;}camera.moved();centerView(0.72,follow?0:undefined);}}><Scan/></Button></div>
        {camera.lost&&<Button variant="secondary" size="icon" className="absolute right-2 top-8 z-[5] size-11" title="Centrar" aria-label="Centrar" onClick={camera.center}><LocateFixed/></Button>}
        <TransformComponent wrapperClass={touch?'pattern-transform painting':'pattern-transform'} contentClass="pattern-content" wrapperProps={touch?gestures:{}}>
          <canvas ref={ref} aria-label="Cuadrícula del patrón" className={onCell||touch?'pattern-board editing':'pattern-board'}
            onPointerDown={e=>{if(!onCell)return;paint.current=true;e.currentTarget.setPointerCapture(e.pointerId);cell(e);}}
            onPointerMove={e=>{if(paint.current)cell(e);}}
            onPointerUp={()=>{paint.current=false;}} onPointerCancel={()=>{paint.current=false;}} />
        </TransformComponent>
        <PatternRulers pattern={pattern} start={start} ratio={ratio} cellWidth={cw} marks={marks} surface={surface}/>
      </>}
    </TransformWrapper>
  </div>;
}
