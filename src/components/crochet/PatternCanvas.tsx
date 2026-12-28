import { useEffect, useRef } from 'react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import { Minus, Plus, Scan } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PatternRulers, type RulerMarks } from './PatternRulers';
import type { Corner, Pattern, PaletteColor } from '@/lib/crochet/types';

export function PatternCanvas({pattern,palette,ratio=1.15,onCell,active,completed,showGrid=true,start,marks}: {
  pattern:Pattern; palette:PaletteColor[]; ratio?:number; onCell?:(i:number)=>void;
  active?:number[]; completed?:Set<number>; showGrid?:boolean; start:Corner; marks?:RulerMarks;
}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const surface=useRef<HTMLDivElement>(null);
  const paint=useRef(false);
  const cw=10,ch=cw*ratio;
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
  },[pattern,palette,ratio,active,completed,showGrid]);
  const cell=(e:React.PointerEvent<HTMLCanvasElement>)=>{const c=ref.current;if(!c)return; const r=c.getBoundingClientRect();const x=Math.floor((e.clientX-r.left)/r.width*pattern.cols),y=Math.floor((e.clientY-r.top)/r.height*pattern.rows);if(x>=0&&x<pattern.cols&&y>=0&&y<pattern.rows)onCell?.(y*pattern.cols+x);};
  return <div className="pattern-surface" ref={surface}>
    <TransformWrapper initialScale={0.72} minScale={0.15} maxScale={12} centerOnInit wheel={{step:0.07}} panning={{disabled:!!onCell}} doubleClick={{disabled:true}}>
      {({zoomIn,zoomOut,centerView})=><>
        <div className="view-tools"><Button variant="secondary" size="icon" title="Alejar" aria-label="Alejar" onClick={()=>zoomOut()}><Minus/></Button><span className="view-label">Vista del patrón</span><Button variant="secondary" size="icon" title="Acercar" aria-label="Acercar" onClick={()=>zoomIn()}><Plus/></Button><Button variant="secondary" size="icon" title="Centrar patrón" aria-label="Centrar patrón" onClick={()=>centerView(0.72)}><Scan/></Button></div>
        <TransformComponent wrapperClass="pattern-transform" contentClass="pattern-content">
          <canvas ref={ref} aria-label="Cuadrícula del patrón" className={onCell?'pattern-board editing':'pattern-board'}
            onPointerDown={e=>{if(!onCell)return;paint.current=true;e.currentTarget.setPointerCapture(e.pointerId);cell(e);}}
            onPointerMove={e=>{if(paint.current)cell(e);}}
            onPointerUp={()=>{paint.current=false;}} onPointerCancel={()=>{paint.current=false;}} />
        </TransformComponent>
        <PatternRulers pattern={pattern} start={start} ratio={ratio} cellWidth={cw} marks={marks} surface={surface}/>
      </>}
    </TransformWrapper>
  </div>;
}
