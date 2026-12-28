import * as T from "three";
import type { Shot } from "./film";
import { Playback, type SceneModel } from "./Scene";
import { figure, lettering, release } from "./Optics";
import { player } from "./BlochScene";
import { pulseDrawing } from "./PulseScene";
import { qubit, distance } from "./PairView";
import { pairFrame } from "./pairs";
import { label } from "./renderGif";

// Separate scene and playback clock. Sampling a GIF must never run the
// live scoring callbacks, move the user's camera, or reveal a level result.
export function frames({sphere:{width,height},model,lens,ink,full}:Shot,pixelRatio:number) {
  const pair="bases" in model;
  const cinematic="cinematic" in model && model.cinematic;
  const radius=pair ? Math.min(width/6.09,height/3.06) : Math.min(width,height)/(cinematic?2.78:2.9);
  const x=width/(2*radius),y=height/(2*radius);
  const camera=new T.OrthographicCamera(-x,x,y,-y,.1,30);
  camera.zoom=lens.zoom;
  camera.updateProjectionMatrix();
  const scene=new T.Scene();
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width,height,false);
  const diagram=pair ? undefined : figure(scene,ink);
  const group=new T.Group();
  scene.add(group);
  const spins=pair ? [qubit(0,ink),qubit(1,ink)] : [];
  spins.forEach(spin=>scene.add(spin.root));
  const pulse="pulse" in model ? pulseDrawing(group,ink) : undefined;
  const game=!pair && !pulse ? player(group,new Playback(),ink) : undefined;
  const host=document.createElement("div");
  const tags=lettering(host,scene);

  function paint(ctx:CanvasRenderingContext2D,p:SceneModel,seconds:number) {
    if (renderer.getContext().isContextLost()) throw Error("Lost GIF drawing surface");
    const a=lens.yaw-seconds*lens.orbit, r=6*Math.cos(lens.tilt);
    camera.position.set(r*Math.cos(a),6*Math.sin(lens.tilt),-r*Math.sin(a));
    camera.lookAt(0,0,0);
    if ("bases" in p) {
      const f=p.run.at(p.progress),goal=p.target && pairFrame(p.target);
      spins.forEach((spin,i)=>{
        spin.root.position.set((i?1:-1)*distance,0,0).applyQuaternion(camera.quaternion);
        spin.update(p,i?f.b:f.a,i?f.axisB:f.axisA,goal?(i?goal.b:goal.a):null,camera,full);
      });
    } else {
      diagram?.(camera,full,!("presentation" in p && p.presentation));
      if ("pulse" in p) pulse!(p,camera,true);
      else if (!("preview" in p)) game!.update(p,0,camera,true);
    }
    renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,0,0,width,height);
    tags.draw(camera);
    for (const tag of host.querySelectorAll<HTMLElement>(".plotLabel:not([hidden])")) {
      label(ctx,tag.dataset.label!,parseFloat(tag.style.left)*width/100,parseFloat(tag.style.top)*height/100,
        pair ? radius*.14 : Math.min(29,Math.min(width,height)/30),ink.ink);
    }
    if ("bases" in p) (p.labels??["A","B"]).forEach((text,i)=>{
      label(ctx,text,width/2+(i?1:-1)*distance*radius,20,18,ink.probes[i]);
    });
  }
  return {paint,dispose(){
    tags.dispose();
    release(scene);
    renderer.dispose();
    renderer.forceContextLoss();
  }};
}
