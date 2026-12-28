import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { gifSize, type Shot } from "./film";
import { Playback, type SceneModel } from "./Scene";
import { Diagram } from "./SceneFallback";
import { camera } from "./coordinates";
import { DiagramInk } from "./ink";
import { FullDetail } from "./Tools";
import { label } from "./renderGif";

// Render the same SVG diagram on machines without WebGL. HTML math labels
// cannot be read back from a canvas, so composite them separately.
export function frames({sphere:{width,height},model,lens,ink,full}:Shot,pixelRatio:number) {
  const pixels=gifSize({width,height},pixelRatio);
  const pair="bases" in model;
  const h=147/lens.zoom,w=pair?304:h;
  const scale=Math.min(width/(2*w),height/(2*h));
  const container=document.createElement("div");
  const root=createRoot(container);
  const clock=new Playback();
  const serializer=new XMLSerializer();
  const image=new Image();
  const fixed=camera(lens);
  async function paint(ctx:CanvasRenderingContext2D,p:SceneModel,seconds:number) {
    const view=lens.orbit ? camera({...lens,yaw:lens.yaw+seconds*lens.orbit}) : fixed;
    flushSync(()=>root.render(<DiagramInk value={ink}><FullDetail value={full}>
      <svg width={pixels.width} height={pixels.height} viewBox={[-w,-h,w*2,h*2].join(" ")}>
        <Diagram model={p} clock={clock} lens={view}/>
      </svg>
    </FullDetail></DiagramInk>));
    const svg=container.firstElementChild!.cloneNode(true) as SVGSVGElement;
    const tags=Array.from(svg.querySelectorAll("foreignObject"),tag=>{
      const translation=tag.closest("g[transform^='translate']")?.getAttribute("transform");
      const offset=translation?parseFloat(translation.slice(10)):0;
      const x=Number(tag.getAttribute("x"))+17+offset,y=Number(tag.getAttribute("y"))+13;
      const text=tag.querySelector("[aria-label]")!.getAttribute("aria-label")!;
      tag.remove();
      return {x,y,text};
    });
    const raw=serializer.serializeToString(svg).replaceAll("var(--ink)",ink.ink);
    image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(raw);
    await image.decode();
    ctx.drawImage(image,0,0,width,height);
    for (const {x,y,text} of tags) label(ctx,text,width/2+x*scale,height/2+y*scale,(pair?13:10)*scale,ink.ink);
  }
  return {paint,dispose:()=>root.unmount()};
}
