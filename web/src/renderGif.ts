import { gifTiming, gifWriter } from "./gif";
import { smoothstep } from "./quantum";
import type { SceneModel } from "./Scene";
import { gifLayout, gifSize, type Shot } from "./film";
import { drawWaves } from "./MiniWave";

function sample({movie,model}:Shot,t:number):SceneModel {
  if (movie.at) return movie.at(t);
  if ("gateSequence" in model) {
    const turns=t*model.gateSequence.length;
    const i=Math.floor(turns);
    return {...model,reviewStep:i+smoothstep(turns-i)};
  }
  if ("run" in model) return {...model,progress:t};
  throw Error("Missing animation");
}

// Draw the same math glyphs as the DOM labels onto the opaque GIF canvas.
// Using the local KaTeX fonts keeps the frames independent of external URLs.
export function label(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,size:number,color:string) {
  ctx.save();
  ctx.fillStyle=color;
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.font=(text==="x"||text==="y"?"italic "+size+"px KaTeX_Math":size+"px KaTeX_Main");
  ctx.fillText(text.replace("|","∣"),x,y);
  ctx.restore();
}

export async function renderGif(shot:Shot,include:boolean,scale:number,signal:AbortSignal,report:(n:number)=>void) {
  signal.throwIfAborted();
  const {movie,paper,ink,sphere}=shot;
  const layout=gifLayout(shot,include);
  const {inset}=layout;
  const {width,height}=gifSize(layout,scale);
  const canvas=document.createElement("canvas");
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true,alpha:false})!;
  // Keep type and plot geometry in layout units while both renderers
  // rasterize their geometry at the requested physical pixel resolution.
  ctx.scale(scale,scale);
  const writer=gifWriter(width,height,!!movie.loop,paper,ink);
  const frames=gifTiming(movie.seconds);
  const renderer=shot.lens.svg ? await import("./svgFrames") : await import("./webglFrames");
  await document.fonts.ready;
  signal.throwIfAborted();
  const scene=renderer.frames(shot,scale);
  try {
    let last=performance.now();
    for (const [i,{progress,delay}] of frames.entries()) {
      signal.throwIfAborted();
      ctx.fillStyle=paper;
      ctx.fillRect(0,0,layout.width+1,layout.height+1);
      ctx.save();
      ctx.translate(sphere.x,sphere.y);
      const model=sample(shot,progress);
      await scene.paint(ctx,model,progress*movie.seconds);
      ctx.restore();
      if (inset && movie.plot) {
        ctx.save();
        ctx.translate(inset.x,inset.y);
        drawWaves(ctx,movie.plot,ink,"pulse" in model?model.progress:progress,inset.width,inset.height);
        ctx.restore();
      }
      writer.add(ctx.getImageData(0,0,width,height).data,delay);
      // Yield between frames for playback, progress, and cancellation.
      if (performance.now()-last>32) {
        report((i+1)/frames.length);
        await new Promise(resolve=>setTimeout(resolve,0));
        last=performance.now();
      }
    }
    return writer.finish();
  } finally {
    scene.dispose();
    canvas.width=canvas.height=0;
  }
}
