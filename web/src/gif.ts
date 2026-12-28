import type { Ink } from "./ink";

// GIF delays are integer centiseconds. Round cumulative times so fractional
// frame delays never accumulate drift. Bound work even for an hour-long pass.
export function gifTiming(seconds: number) {
  const ticks = Math.max(1,Math.round(seconds*100));
  const count = Math.min(720, ticks, Math.max(2,Math.round(ticks/4)));
  const boundary = (i:number) => Math.round(i*ticks/count);
  return Array.from({length:count},(_,i)=>({
    progress: count===1 ? 1 : i/(count-1),
    delay: boundary(i+1)-boundary(i),
  }));
}

// One palette across the whole animation keeps thin lines stable. Reserve
// ramps for the actual diagram inks blended onto the selected paper.
function palette(background: string, ink: Ink) {
  const rgb = (hex:string) => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const paper = rgb(background);
  const colors = [ink.ink,...ink.probes,ink.phase,ink.target,ink.axis,...ink.pinned];
  const table = new Uint8Array(768);
  table.set(paper);
  let slot = 1;
  for (const hex of colors) {
    const c = rgb(hex);
    for (let i=1;i<=25;i++) {
      table.set(c.map((v,k)=>Math.round(paper[k]+(v-paper[k])*i/25)),3*slot++);
    }
  }
  const cache = new Uint8Array(1<<18);
  cache.fill(255);
  function index(r:number,g:number,b:number) {
    if (r===paper[0] && g===paper[1] && b===paper[2]) return 0;
    const key = (r>>2)<<12 | (g>>2)<<6 | (b>>2);
    if (cache[key]!==255) return cache[key];
    let best = Infinity, match = 0;
    for (let i=0;i<slot;i++) {
      const d = (r-table[i*3])**2 + (g-table[i*3+1])**2 + (b-table[i*3+2])**2;
      if (d<best) { best=d; match=i; }
    }
    return cache[key]=match;
  }
  return {table,index};
}

// GIF89a LZW. Each key extends a 12-bit prefix with one palette index.
// Reset only occupied dictionary entries when starting a new block.
function compressor() {
  const dictionary = new Uint16Array(1<<20);
  const keys = new Uint32Array(4096);
  return (out:number[],pixels:Uint8Array,width:number,x:number,y:number,w:number,h:number)=>{
    let size=9, next=258, bits=0, pending=0, block=out.length;
    out.push(0);
    function byte(value:number) {
      if (out[block]===255) { block=out.length; out.push(0); }
      out[block]++;
      out.push(value & 255);
    }
    function write(code:number) {
      pending |= code<<bits;
      bits+=size;
      while (bits>=8) { byte(pending); bits-=8; pending>>>=8; }
      // The decoder installs the previous extension as it reads this code.
      if (next===1<<size && size<12) size++;
    }
    function reset() {
      for (let i=258;i<next;i++) dictionary[keys[i]]=0;
      size=9;
      next=258;
    }
    write(256);
    let prefix=pixels[y*width+x];
    for (let row=0;row<h;row++) {
      const start=(y+row)*width+x;
      for (let i=start+(row===0?1:0);i<start+w;i++) {
        const value=pixels[i], key=(prefix<<8)|value;
        if (dictionary[key]) { prefix=dictionary[key]; continue; }
        write(prefix);
        if (next<4096) {
          keys[next]=key;
          dictionary[key]=next++;
        } else { write(256); reset(); }
        prefix=value;
      }
    }
    write(prefix);
    write(257);
    reset();
    if (bits) byte(pending);
    out.push(0);
  };
}

export function gifWriter(width:number,height:number,loop:boolean,background:string,ink:Ink) {
  const {table,index}=palette(background,ink);
  const compress=compressor();
  const word=(v:number)=>[v&255,v>>8];
  const text=(s:string)=>Array.from(s,c=>c.charCodeAt(0));
  const parts:BlobPart[]=[new Uint8Array([...text("GIF89a"),...word(width),...word(height),247,0,0]),table];
  if (loop) parts.push(new Uint8Array([33,255,11,...text("NETSCAPE2.0"),3,1,0,0,0]));
  const previous = new Uint8Array(width*height).fill(255);
  const delta = new Uint8Array(width*height);
  function add(data:Uint8ClampedArray,delay:number) {
    let x=width,y=height,right=-1,bottom=-1;
    for (let i=0,j=0;i<delta.length;i++,j+=4) {
      const color=index(data[j],data[j+1],data[j+2]);
      if (previous[i]===color) { delta[i]=255; continue; }
      previous[i]=delta[i]=color;
      const cx=i%width, cy=Math.floor(i/width);
      x=Math.min(x,cx); right=Math.max(right,cx);
      y=Math.min(y,cy); bottom=cy;
    }
    // Keep the preceding image and paint only changed pixels. An unchanged
    // frame still needs its delay, represented by a transparent 1x1 block.
    if (right<0) x=y=right=bottom=0;
    const w=right-x+1,h=bottom-y+1;
    const bytes=[33,249,4,5,...word(delay),255,0,44,...word(x),...word(y),...word(w),...word(h),0,8];
    compress(bytes,delta,width,x,y,w,h);
    parts.push(new Uint8Array(bytes));
  }
  return {add,finish:()=>new Blob([...parts,new Uint8Array([59])],{type:"image/gif"})};
}
