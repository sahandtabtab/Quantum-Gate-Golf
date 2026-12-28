import { DiagramInk, type Ink } from "./ink";
import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import * as T from "three";
import { eye } from "./coordinates";
import { viewOf, type LensRef } from "./film";
import { FullDetail } from "./Tools";
import { drawingSurface } from "./Scene";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { UP, beam, figure, lettering, line, release, rotationAxis, target, world } from "./Optics";
import { pairFrame, type PairRun, type PairState, type Basis } from "./pairs";
import type { Vec3 } from "./quantum";
import { experimentPath } from "./Traces";

export type PairProps = {
  run: Pick<PairRun, "duration" | "at">;
  progress: number;
  resetView: number;
  orbit?: boolean;
  target: PairState | null;
  bases: [Basis,Basis] | null;
  labels?: [string, string];
  measurementAxes?: [Vec3, Vec3];
};

export const distance = 1.59;
const directions: Record<Basis,Vec3> = { X:[1,0,0], Y:[0,1,0], Z:[0,0,1] };

export function qubit(index:number,ink:Ink) {
  const color=ink.probes[index];
  const root=new T.Group();
  const local=beam(color);
  const diagram=figure(root,ink);
  const drive=rotationAxis(ink);
  const marker=target(ink.target);
  const trace=new T.Group();
  const measurement=new T.Group();
  const pole=line([UP.clone().multiplyScalar(-1),UP.clone().multiplyScalar(1)],color,.99,true);
  const detector=target(color);
  detector.position.y=1;
  const ray=line([new T.Vector3(),UP],color,.9);
  measurement.add(pole,detector,ray);
  root.add(local.root,drive,marker,trace,measurement);
  let last:PairProps["run"]|undefined;
  let reveal:((t:number)=>void)|undefined;
  return {
    root,
    update(p:PairProps, value:Vec3, axis:Vec3|null, goal:Vec3|null, camera:T.Camera, full:boolean) {
      diagram(camera,full,true);
      local.point(value);
      marker.quaternion.copy(camera.quaternion);
      marker.visible=!!goal;
      if(goal) marker.position.copy(world(goal));
      drive.visible=!!axis&&p.progress>0&&p.progress<1;
      if(axis) drive.quaternion.setFromUnitVectors(UP,world(axis).normalize());
      measurement.visible = !!p.bases;
      if (p.bases) measurement.quaternion.setFromUnitVectors(UP,world(p.measurementAxes?.[index] ?? directions[p.bases[index]]));
      ray.visible=!!p.measurementAxes;
      if(p.run!==last) {
        release(trace);
        last=p.run;
        reveal=p.run.duration>0 ? experimentPath(trace,t=>{
          const f=p.run.at(t);
          return world(index?f.b:f.a);
        },color) : undefined;
      }
      reveal?.(p.progress);
    }
  };
}

export default function PairView(props:PairProps & {lensRef:LensRef}) {
  const palette=useContext(DiagramInk);
  const latestInk=useRef(palette);
  const full=useContext(FullDetail);
  const detail=useRef(full);
  const mount=useRef<HTMLDivElement>(null);
  const live=useRef(props);
  useLayoutEffect(()=>{live.current=props;detail.current=full;latestInk.current=palette;});
  useEffect(()=>{
    const host=mount.current!;
    const scene=new T.Scene();
    const surface=drawingSurface(host);
    if(!surface) return;
    const renderer=new T.WebGLRenderer(surface);
    const ratio=Math.min(window.devicePixelRatio,2);
    renderer.setPixelRatio(ratio);
    host.appendChild(renderer.domElement);
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,30);
    camera.position.copy(world(eye));
    camera.lookAt(0,0,0);
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.enableDamping=true;
    controls.enableZoom=false;
    controls.enablePan=false;
    controls.rotateSpeed=.62;
    props.lensRef.current=()=>viewOf(camera,controls.autoRotate?controls.autoRotateSpeed:0);
    function drawPair(ink:Ink) {
      const spins=[qubit(0,ink),qubit(1,ink)];
      scene.add(...spins.map(x=>x.root));
      return {ink,spins,tags:lettering(host,scene)};
    }
    let pair=drawPair(latestInk.current);
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let dirty=true;
    let pendingSize:[number,number]|undefined;
    const resize=()=>{
      const {width,height}=host.getBoundingClientRect();
      if(!width||!height) return;
      const radius=Math.min(width/6.09,height/3.06);
      camera.right=width/(2*radius);
      camera.left=-camera.right;
      camera.top=height/(2*radius);
      camera.bottom=-camera.top;
      camera.updateProjectionMatrix();
      host.style.setProperty("--label-size",T.MathUtils.clamp(radius*.14,12,19)+"px");
      host.style.setProperty("--pair-offset",distance*radius+"px");
      pendingSize=[width,height];
      dirty=true;
    };
    const observer=new ResizeObserver(resize);
    observer.observe(host);
    resize();
    let frame=0, tick=0;
    let touched=false, detailed:boolean|undefined;
    controls.addEventListener("start",()=>{touched=true;});
    let prev:PairProps|undefined;
    let reference:ReturnType<typeof pairFrame>|null=null;
    function draw(now:number) {
      const p=live.current;
      if(pair.ink!==latestInk.current) {
        pair.tags.dispose();
        release(scene);
        pair=drawPair(latestInk.current);
        dirty=true;
      }
      if(detailed!==detail.current) {
        detailed=detail.current;
        dirty=true;
      }
      if(p.resetView!==prev?.resetView) controls.reset();
      if(!prev||p.target!==prev.target) reference=p.target ? pairFrame(p.target) : null;
      const changed=p.run!==prev?.run || p.progress!==prev.progress || p.resetView!==prev.resetView ||
        p.target!==prev.target || p.measurementAxes!==prev.measurementAxes || p.bases?.[0]!==prev.bases?.[0] || p.bases?.[1]!==prev.bases?.[1];
      controls.autoRotate=!!p.orbit&&!touched&&!reduced.matches;
      controls.autoRotateSpeed=1.15;
      const moved=controls.update(Math.min(.1,(now-tick)/1000));
      tick=now;
      if(dirty||changed||moved) {
        const f=p.run.at(p.progress);
        // Lock the two centres in screen space. Orbiting rotates both local
        // frames identically, never putting one qubit behind the other.
        pair.spins.forEach((spin,i)=>{
          spin.root.position.set((i?1:-1)*distance,0,0).applyQuaternion(camera.quaternion);
          spin.update(p,i?f.b:f.a,i?f.axisB:f.axisA,reference?(i?reference.b:reference.a):null,camera,!!detailed);
        });
        // Resizing clears the drawing buffer. Paint in the same frame.
        if(pendingSize) {
          renderer.setSize(...pendingSize,false);
          pendingSize=undefined;
        }
        renderer.render(scene,camera);
        dirty=false;
        pair.tags.draw(camera);
      }
      prev=p;
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return ()=>{
      cancelAnimationFrame(frame);
      props.lensRef.current=null;
      observer.disconnect();
      controls.dispose();
      release(scene);
      pair.tags.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  },[]);
  const labels = props.labels ?? ["A", "B"];
  return <div className="sceneMount pairMount" data-testid="pair-scene"
    aria-label={`Reduced states of qubits ${labels[0]} and ${labels[1]}. Drag to orbit both.`} ref={mount}>
    {labels.map((tag,i)=><span key={tag} style={{position:"absolute",pointerEvents:"none",top:"var(--pair-tag-top, 2%)",zIndex:1,
      fontSize:13,letterSpacing:".08em",fontWeight:650,transform:"translateX(-50%)",
      color:palette.probes[i],left:"calc(50% "+(i?"+":"-")+" var(--pair-offset))"}}>{tag}</span>)}
  </div>;
}
