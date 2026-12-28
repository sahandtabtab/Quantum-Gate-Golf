import { useContext, useLayoutEffect, useRef } from "react";
import { DiagramInk, type Ink } from "./ink";
import type { Vec3 } from "./quantum";
import { pulseTime } from "./pulseUnits";

export type WavePlot = {
  fields: Vec3[]; pin?: Vec3[]; visible: boolean[]; enabled?: boolean[];
  scales: number[]; duration:number; labUnits?:boolean;
};

// Share the same piecewise-constant pulse, colors and time cursor between
// the read-only inset and downloaded frames. Coordinates are local to the plot.
export function drawWaves(ctx: CanvasRenderingContext2D, plot: WavePlot, ink: Ink,
  u: number, width: number, height: number) {
  const {fields, pin, visible, scales, duration} = plot;
  const channels = [0,1,2].filter(k=>visible[k]);
  if (!channels.length) return;
  ctx.save();
  const font = Math.min(height*.115,width*.072,19);
  const left = font*1.8, right = width-2;
  const row = (height-font*1.6)/channels.length;
  const cursor = left + (right-left)*u;
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(1,font/10);
  ctx.lineJoin = "round";
  for (const [i,k] of channels.entries()) {
    const y = row*(i+.5);
    const scale = .40*row/scales[k];
    const enabled = plot.enabled?.[k]!==false;
    ctx.fillStyle = ink.probes[k];
    ctx.globalAlpha = enabled ? 1 : .4;
    ctx.font = "italic "+font+"px KaTeX_Math";
    if (plot.labUnits) ctx.fillText("xyz"[k],1,y);
    else {
      ctx.fillText("b",1,y);
      ctx.font = "italic "+font*.75+"px KaTeX_Math";
      ctx.fillText("xyz"[k],1+font*.48,y+font*.28);
    }
    ctx.globalAlpha = .18;
    ctx.fillStyle = ink.ink;
    ctx.fillRect(left,y,right-left,1);
    for (const source of pin && pin!==fields ? [pin,fields] : [fields]) {
      const current = source===fields;
      const path = new Path2D();
      const dx = (right-left)/source.length;
      path.moveTo(left,y);
      source.forEach((v,j)=>{
        const level = y-scale*v[k];
        path.lineTo(left+j*dx,level);
        path.lineTo(left+(j+1)*dx,level);
      });
      ctx.globalAlpha = current ? (enabled?1:.4) : .6;
      ctx.strokeStyle = current ? ink.probes[k] : ink.pinned[k];
      ctx.setLineDash(current?[]:[4,3]);
      ctx.stroke(path);
      if (current) {
        path.lineTo(right,y);
        ctx.globalAlpha = enabled ? .105 : .04;
        ctx.fillStyle = ink.probes[k];
        ctx.fill(path);
      }
    }
  }
  ctx.globalAlpha = .82;
  ctx.fillStyle = ink.ink;
  ctx.fillRect(cursor-.5,0,1,row*channels.length);
  ctx.font = font*.9+'px "CMU Serif", serif';
  const time=(t:number)=>plot.labUnits?t.toFixed(2):pulseTime(t);
  ctx.fillText(time(u*duration),left,height-font*.56);
  ctx.textAlign = "right";
  ctx.fillText(time(duration),right,height-font*.56);
  ctx.restore();
}

export function MiniWave({plot,u}: {plot:WavePlot;u:number}) {
  const ink = useContext(DiagramInk);
  const ref = useRef<HTMLCanvasElement>(null);
  const repaint = useRef(()=>{});
  useLayoutEffect(()=>{
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    repaint.current = ()=>{
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(2,window.devicePixelRatio);
      if (canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)) {
        canvas.width = Math.round(w*ratio);
        canvas.height = Math.round(h*ratio);
      }
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.clearRect(0,0,w,h);
      drawWaves(ctx,plot,ink,u,w,h);
    };
    repaint.current();
  },[ink,plot,u]);
  useLayoutEffect(()=>{
    const observer = new ResizeObserver(()=>repaint.current());
    observer.observe(ref.current!);
    return ()=>observer.disconnect();
  },[]);
  return <canvas className="miniWave" role="img" aria-label="Pulse waveforms and playback cursor" ref={ref}/>;
}
