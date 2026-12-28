import type { Layer, PaletteColor, Pattern } from './types';

export const DEMO_LAYER_ID = 'demo-garden';

export const DEMO_PALETTE: PaletteColor[] = [
  { id:'ivory', hex:'#f5f0df', name:'Marfil' },
  { id:'rose', hex:'#cc5962', name:'Rosa arcilla' },
  { id:'pink', hex:'#e9a3a0', name:'Rosa pétalo' },
  { id:'leaf', hex:'#4d7963', name:'Verde hoja' },
  { id:'forest', hex:'#284d3e', name:'Verde bosque' },
  { id:'sun', hex:'#e6b955', name:'Miel' },
];

/** A deterministic editable sample; no browser APIs or generated IDs at module scope. */
export function demoPattern(): Pattern {
  const cols=64, rows=64, cells=new Array<number>(cols*rows).fill(0);
  const rect=(x:number,y:number,w:number,h:number,k:number)=>{ for(let r=Math.max(0,y);r<Math.min(rows,y+h);r++) for(let c=Math.max(0,x);c<Math.min(cols,x+w);c++) cells[r*cols+c]=k; };
  const tulip=(x:number,y:number,size:number,k:number)=>{
    rect(x,y+10*size,2*size,15*size,4);
    for(let i=0;i<7;i++){rect(x-2*size-i*size,y+(15-i)*size,2*size,3*size,3);rect(x+2*size+i*size,y+(18-i)*size,2*size,3*size,3);}
    rect(x-5*size,y,3*size,9*size,k);rect(x-2*size,y+3*size,6*size,9*size,k);rect(x+4*size,y,3*size,9*size,k);
    rect(x-3*size,y+9*size,8*size,3*size,k); rect(x-1*size,y+5*size,2*size,5*size,2);
  };
  for(let i=0;i<64;i++){rect(i,0,1,1,3);rect(i,63,1,1,3);rect(0,i,1,1,3);rect(63,i,1,1,3);}
  tulip(31,16,1,1);tulip(13,29,1,2);tulip(50,29,1,1);
  for(let y=4;y<17;y++) for(let x=45;x<58;x++) if((x-51)**2+(y-10)**2<=30) cells[y*cols+x]=5;
  for(const [x,y] of ([[9,8],[19,15],[42,22],[57,19],[7,22],[40,7]] as const)){rect(x,y,1,3,5);rect(x-1,y+1,3,1,5);}
  rect(7,57,51,2,3);rect(11,59,43,2,4);
  return {cols,rows,cells};
}

export function demoLayer(): Layer {
  const p=demoPattern();
  let rectangles='';
  p.cells.forEach((k,i)=>{rectangles+=`<rect x="${i%p.cols*10}" y="${Math.floor(i/p.cols)*11.5}" width="10" height="11.5" fill="${DEMO_PALETTE[k]?.hex ?? '#f5f0df'}"/>`;});
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="736" viewBox="0 0 640 736">${rectangles}</svg>`;
  return {id:DEMO_LAYER_ID,name:'Jardín de tulipanes',src:`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,naturalW:640,naturalH:736,x:320,y:368,scale:1,rotation:0,flipX:false,flipY:false,opacity:1,crop:{x:0,y:0,w:1,h:1},visible:true};
}
