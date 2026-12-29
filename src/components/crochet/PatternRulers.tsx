import { useEffect, useState, type RefObject } from 'react';
import { useTransformComponent } from 'react-zoom-pan-pinch';
import { colOrigin, rowOrigin } from '@/lib/crochet/reading';
import { rulerLabels } from '@/lib/crochet/ruler';
import type { Corner, Pattern } from '@/lib/crochet/types';
import { usePhone } from '@/hooks/use-phone';

/** Lines to highlight in the rulers, as rows and columns of the pattern counted from the top left. */
export interface RulerMarks { row?: number|undefined; col?: number|undefined; rows?: number[]|undefined; cols?: number[]|undefined }

/** Row and column numbers that stay at the edges while the pattern is moved or zoomed. */
export function PatternRulers({pattern,start,ratio,cellWidth,marks,surface}:{
  pattern:Pattern; start:Corner; ratio:number; cellWidth:number; marks?:RulerMarks|undefined; surface:RefObject<HTMLDivElement|null>;
}) {
  const {scale,x,y}=useTransformComponent(({state})=>({scale:state.scale,x:state.positionX,y:state.positionY}));
  const [view,setView]=useState({w:0,h:0});
  useEffect(()=>{
    const el=surface.current?.querySelector('.pattern-transform');
    if(!el||typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(()=>setView({w:el.clientWidth,h:el.clientHeight}));
    observer.observe(el);
    return()=>observer.disconnect();
  },[surface]);
  // En el teléfono los números son de 14 px y necesitan más separación.
  const phone=usePhone();
  const {rows,cols}=pattern,cw=cellWidth*scale,ch=cw*ratio;
  const rowNumber=(r:number)=>rowOrigin(start)==='b'?rows-r:r+1;
  const colNumber=(c:number)=>colOrigin(start)==='r'?cols-c:c+1;
  const dots=(lines:number[]|undefined,offset:number,cell:number,size:number)=>(lines??[]).map(line=>({line,at:offset+(line+0.5)*cell})).filter(d=>d.at>=0&&d.at<=size);
  return <div aria-hidden="true">
    <div className="pattern-ruler rows">
      {rulerLabels({count:rows,numberOf:rowNumber,offset:y,cell:ch,view:view.h,needed:phone?21:18,current:marks?.row}).map(l=><span key={l.line} className={l.line===marks?.row?'current':undefined} style={{top:l.at}}>{l.number}</span>)}
      {dots(marks?.rows,y,ch,view.h).map(d=><i key={d.line} style={{top:d.at}}/>)}
    </div>
    <div className="pattern-ruler cols">
      {rulerLabels({count:cols,numberOf:colNumber,offset:x,cell:cw,view:view.w,needed:(phone?12:11)+(phone?8:7)*String(cols).length,current:marks?.col}).map(l=><span key={l.line} className={l.line===marks?.col?'current':undefined} style={{left:l.at}}>{l.number}</span>)}
      {dots(marks?.cols,x,cw,view.w).map(d=><i key={d.line} style={{left:d.at}}/>)}
    </div>
  </div>;
}
