import { describe, expect, it } from 'vitest';
import { runPipeline, resample, fromRGBA } from './pipeline';
import { defaultProject } from './defaults';
import { physicalDimensions, physicalRatio } from './stitches';
import { buildLines, advance, currentBlock } from './reading';

describe('compilation',()=>{
  it('nearest-neighbor maps only registered palette colors',()=>{
    const opts={...defaultProject().compile,autoPalette:false,resample:'nearest' as const};
    const result=runPipeline({w:2,h:1,rgba:new Uint8ClampedArray([255,0,0,255,0,0,255,255]),cols:2,rows:1,opts,palette:[[255,0,0],[0,0,255]]},[255,255,255]);
    expect(result.cells).toEqual([0,1]);
  });
  it.each(['brightness','contrast','saturation'] as const)('%s changes the photo but not the selected background',key=>{
    const opts={...defaultProject().compile,autoPalette:true,colors:2,[key]:60};
    const r=runPipeline({w:2,h:1,rgba:new Uint8ClampedArray([90,60,40,255,0,0,0,0]),cols:2,rows:1,opts,palette:[]},[200,150,100]);
    const at=(i:number)=>r.palette[r.cells[i]??-1]?.map(Math.round);
    expect(at(1)).toEqual([200,150,100]);
    expect(at(0)).not.toEqual([90,60,40]);
  });
  it.each(['kmeans','median'] as const)('automatic palette (%s) never repeats a color',quantizer=>{
    const opts={...defaultProject().compile,autoPalette:true,colors:6,quantizer,resample:'nearest' as const};
    const rgba=new Uint8ClampedArray(16*4);
    for(let i=0;i<16;i++)rgba.set(i<3?[90,60,40,255]:i<5?[20,120,60,255]:[200,150,100,255],i*4);
    const r=runPipeline({w:4,h:4,rgba,cols:4,rows:4,opts,palette:[]},[200,150,100]);
    expect(new Set(r.palette.map(String)).size).toBe(r.palette.length);
    expect(r.cells.every(c=>c>=0&&c<r.palette.length)).toBe(true);
    expect(r.palette[r.cells[15]??-1]).toEqual([200,150,100]);
  });
  it('empty transparent areas compile to the selected background',()=>{
    const opts={...defaultProject().compile,autoPalette:true,colors:2};
    const r=runPipeline({w:1,h:1,rgba:new Uint8ClampedArray([0,0,0,0]),cols:1,rows:1,opts,palette:[]},[255,255,255]);
    expect(r.palette[r.cells[0]??0]).toEqual([255,255,255]);
  });
  it('area averaging blends equal red and blue cells',()=>{
    const r=resample(fromRGBA(2,1,new Uint8ClampedArray([255,0,0,255,0,0,255,255])),1,1,'area');
    expect(r.data[0]).toBeCloseTo(127.5);expect(r.data[2]).toBeCloseTo(127.5);
  });
  it('mosaic expands each visual row into two physical passes without changing overall shape',()=>{
    const s={...defaultProject().settings,cols:10,rows:20,stitch:'mosaic' as const};
    expect(physicalDimensions(s)).toEqual({cols:10,rows:40});expect(physicalRatio(s)).toBe(0.5);
  });
  it('filet expands each visual column into two stitches without changing overall shape',()=>{
    const s={...defaultProject().settings,cols:10,rows:20,stitch:'filet' as const};
    expect(physicalDimensions(s)).toEqual({cols:20,rows:20});expect(physicalRatio(s)).toBe(2);
  });
});

describe('tracker blocks',()=>{
  it('diagonal order visits every C2C block exactly once from bottom right',()=>{
    const L=buildLines({cols:3,rows:3,reading:'diagonal',start:'br'},'stitch');
    expect(L.order[0]).toBe(8);expect(new Set(L.order).size).toBe(9);expect(L.lines.map(l=>l.length)).toEqual([1,2,3,2,1]);
  });
  it('column advances zigzag from the starting corner',()=>{
    const L=buildLines({cols:2,rows:3,reading:'zigzag',start:'br'},'col');expect(L.lines).toEqual([[5,3,1],[0,2,4]]);
  });
  it('exact custom jumps cross row boundaries and reverse by the same size',()=>{
    const L=buildLines({cols:4,rows:3,reading:'zigzag',start:'br'},'stitch');
    const p={mode:'stitch' as const,position:3,step:5};
    expect(currentBlock(L,p)).toEqual([8,4,5,6,7]);
    const next=advance(L,p,1);expect(next).toBe(8);expect(advance(L,{...p,position:next},-1)).toBe(3);
  });
});
