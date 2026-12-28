import type { RefObject } from "react";
import type { WavePlot } from "./MiniWave";
import type { Ink } from "./ink";
import type { SceneModel } from "./Scene";

export type Movie = {
  name: string;
  seconds: number;
  loop?: boolean;
  at?: (progress: number) => SceneModel;
  plot?: WavePlot;
  focus?: boolean;
};

export type Lens = { yaw: number; tilt: number; zoom: number; orbit: number; svg: boolean };
export type LensRef = RefObject<(() => Lens) | null>;
export type Box = { x:number; y:number; width:number; height:number };
export type Shot = {
  model: SceneModel; movie: Movie; lens: Lens; ink: Ink; full: boolean; paper: string;
  width:number; height:number; sphere:Box; inset?:Box;
};

// Lay out waveform panels before scaling, so the picker shows exactly the
// dimensions written to the GIF, including a portrait or landscape inset.
export function gifLayout(shot:Shot,include:boolean) {
  const {width,height,inset}=shot;
  if (!include) return {width,height,inset:undefined};
  if (shot.movie.focus) return {width,height,inset};
  return {width,height:height+180,inset:{x:54,y:height,width:width-108,height:155}};
}

export function gifSize(layout:{width:number;height:number},scale:number) {
  return {width:Math.round(layout.width*scale),height:Math.round(layout.height*scale)};
}

// Keep custom canvases within a 4K frame's pixel budget, even for a tall
// phone screen. WebGL and the encoder need several buffers per frame.
export function maxGifWidth({width,height}:{width:number;height:number}) {
  return Math.floor(Math.min(3840,3840*width/height,Math.sqrt(3840*2160*width/height)));
}

// The live camera looks towards the origin in Three's (x,z,-y) coordinates.
export function viewOf(camera:{position:{x:number;y:number;z:number};zoom:number},speed:number):Lens {
  const {x,y,z}=camera.position;
  return {yaw:Math.atan2(-z,x),tilt:Math.atan2(y,Math.hypot(x,z)),
    zoom:camera.zoom,orbit:Math.PI*speed/30,svg:false};
}

// In focus mode copy the visible layout, including the inset's placement
// on portrait screens. Ordinary exports crop the empty sides of the stage.
export function framing(host:HTMLElement,pair:boolean,focus:boolean) {
  if (focus) {
    const mount=host.querySelector(".sceneMount")!;
    const viewport=host.closest(".pulseViewport")!;
    const view=viewport.getBoundingClientRect();
    const ratio=Math.min(1120/Math.max(view.width,view.height),720/Math.min(view.width,view.height));
    const box=(el:Element):Box=>{
      const r=el.getBoundingClientRect();
      return {x:Math.round((r.x-view.x)*ratio),y:Math.round((r.y-view.y)*ratio),
        width:Math.round(r.width*ratio),height:Math.round(r.height*ratio)};
    };
    const mini=viewport.querySelector(".miniWave");
    return {width:Math.round(view.width*ratio),height:Math.round(view.height*ratio),
      sphere:box(mount),inset:mini ? box(mini) : undefined};
  }
  const width=pair?960:640,height=pair?484:640;
  return {width,height,sphere:{x:0,y:0,width,height},inset:undefined};
}
