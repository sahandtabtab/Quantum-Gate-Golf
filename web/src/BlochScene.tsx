import { DiagramInk, type Ink } from "./ink";
import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import * as T from "three";
import { surfacePicker, type PickOptions } from "./Picking";
import { FullDetail } from "./Tools";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gateRotation, type GateRotation, type Vec3 } from "./quantum";
import { drawingSurface, type Playback } from "./Scene";
import type { ExperimentMode, ExperimentRun } from "./dynamics";
import { UP, beam, figure, lettering, release, rotationAxis, target, world } from "./Optics";
import { eye } from "./coordinates";
import { viewOf, type LensRef } from "./film";
import { illustration } from "./Polar";
import { pulseDrawing, type PulseProps } from "./PulseScene";
import { experimentTrace, track } from "./Traces";

export type LabProps = {
  run: ExperimentRun;
  progress: number;
  mode: ExperimentMode;
  scan?: number;
  target: Vec3;
  resetView: number;
  cinematic?: boolean;
  orbit?: boolean;
};
export type MenuProps = { preview: number };
export type GameProps = PickOptions & {
  keyVectors: Vec3[];
  probeKeyVectors?: Vec3[][];
  focusedProbe?: number;
  gateSequence: string[];
  gateErrorEpsilon: number;
  targetVector: Vec3 | null;
  solved: boolean;
  replayNonce: number;
  speed: number;
  reviewStep: number | null;
  draftPreview?: boolean;
  resetView: number;
  cinematic?: boolean;
  orbit?: boolean;
  onGate: (index: number) => void;
  onAnimationNearEnd: () => void;
  onAnimationComplete: () => void;
  onProgress?: (turns: number) => void;
  ghostSequence?: string[];
  ghostVectors?: Vec3[][];
  presentation?: boolean;
};
type Props = GameProps | LabProps | MenuProps | PulseProps;

function rotations(sequence:string[], error:number) {
  return sequence.map(name => {
    const {axis,angle}=gateRotation(name);
    return {axis,angle:angle*(1+error)};
  });
}

export function player(scene:T.Group, clock:Playback, ink:Ink) {
  const labTrails=new T.Group();
  const axis=rotationAxis(ink);
  const probes=ink.probes.map(c=>({ ...beam(c), trail:new T.Group(), ghost:new T.Group() }));
  const mark=target(ink.target);
  scene.add(labTrails,mark,axis,...probes.flatMap(p=>[p.root,p.trail,p.ghost]));
  let previous: GameProps | undefined;
  let pulses: GateRotation[]=[];
  let tracks: ReturnType<typeof track>[]=[];
  let lab: ReturnType<typeof experimentTrace> | undefined;
  let current: ExperimentRun | undefined;
  let progress=-1;
  let scan:number|undefined;

  function aim(v:Vec3|null) {
    mark.visible=!!v;
    if(v) mark.position.copy(world(v));
  }
  function align(v:Vec3|null) {
    axis.visible=!!v;
    if(v) axis.quaternion.setFromUnitVectors(UP,world(v).normalize());
  }
  // The showcase switches between experiments and circuits in one scene.
  function clearTrails() {
    release(labTrails);
    probes.forEach(probe=>release(probe.trail));
  }
  function load(p:GameProps) {
    clearTrails();
    pulses=rotations(p.gateSequence,p.gateErrorEpsilon);
    tracks=(p.probeKeyVectors??[p.keyVectors]).map((states,i)=>track(probes[i].trail,states,pulses,i,ink));
  }

  function update(p:GameProps|LabProps,time:number,camera:T.Camera,dirty:boolean) {
    if("run" in p) {
      if(p.run!==current) {
        clearTrails();
        previous=undefined;
        current=p.run;
        lab=experimentTrace(labTrails,p.run,p.mode==="interference" && !!p.cinematic,ink);
        aim(p.mode==="interference"||p.cinematic?null:p.target);
        probes[1].root.visible=probes[2].root.visible=false;
        dirty=true;
      }
      if(progress!==p.progress || scan!==p.scan || dirty) {
        scan=p.scan;
        progress=p.progress;
        const frame=p.run.at(progress);
        lab?.(frame,progress,camera,scan);
        probes[0].point(frame.mean);
        align(progress>0?frame.axis:null);
        dirty=true;
      }
    } else {
      current=undefined;
      if(!previous || p.replayNonce!==previous.replayNonce || p.draftPreview!==previous.draftPreview ||
        (p.draftPreview && p.keyVectors!==previous.keyVectors)) {
        load(p);
        dirty=true;
      }
      if(p.targetVector!==previous?.targetVector) {
        aim(p.targetVector);
        dirty=true;
      }
      // Switch attention without rebuilding paths or touching the run clock.
      // Hidden trails keep advancing so they reappear at the same angle.
      if(p.focusedProbe!==previous?.focusedProbe) {
        probes.forEach((probe,i)=>{
          const dim=p.focusedProbe!==undefined && p.focusedProbe!==i;
          probe.dim(dim);
          probe.trail.visible=probe.ghost.visible=!dim;
        });
        dirty=true;
      }
      if(p.ghostVectors!==previous?.ghostVectors) {
        probes.forEach(probe=>release(probe.ghost));
        const reference=rotations(p.ghostSequence??[],p.gateErrorEpsilon);
        p.ghostVectors?.forEach((states,i)=>track(probes[i].ghost,states,reference,i,ink,true));
        dirty=true;
      }
      const advancing=clock.running && p.reviewStep===null;
      if(advancing || dirty || p.reviewStep!==previous?.reviewStep || previous?.presentation!==p.presentation) {
        const turns=clock.tick(p,time);
        probes.forEach((probe,i)=>{
          probe.root.visible=!!tracks[i];
          if(tracks[i]) probe.point(tracks[i](turns));
        });
        const i=p.reviewStep!==null?Math.ceil(turns)-1:clock.gate;
        const turn=pulses[i];
        const settled = p.draftPreview && turns === pulses.length;
        align(!settled && (clock.running||p.reviewStep!==null)&&turn?turn.axis:null);
        dirty=true;
      }
      previous=p;
    }
    mark.quaternion.copy(camera.quaternion);
    return dirty;
  }
  return {update};
}

export default function BlochScene(props: Props & {clock:Playback; lensRef:LensRef}) {
  const palette=useContext(DiagramInk);
  const latestInk=useRef(palette);
  const full=useContext(FullDetail);
  const detail=useRef(full);
  const mount=useRef<HTMLDivElement>(null);
  const live=useRef(props);
  useLayoutEffect(()=>{
    live.current=props;
    detail.current=full;
    latestInk.current=palette;
    if("gateSequence" in props) props.clock.sync(props);
  });

  useEffect(()=>{
    const host=mount.current!;
    const title="preview" in live.current;
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,30);
    camera.position.copy(world(eye));
    camera.lookAt(0,0,0);
    const surface=drawingSurface(host);
    if(!surface) return;
    const renderer=new T.WebGLRenderer(surface);
    const ratio=Math.min(window.devicePixelRatio,2);
    renderer.setPixelRatio(ratio);
    host.appendChild(renderer.domElement);
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.enableDamping=true;
    controls.enablePan=false;
    controls.enableZoom=!title;
    controls.minZoom=.7;
    controls.maxZoom=1.65;
    controls.rotateSpeed=.75;
    props.lensRef.current=()=>viewOf(camera,controls.autoRotate?controls.autoRotateSpeed:0);
    const cinematic="cinematic" in live.current && live.current.cinematic;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let dirty=true, first=true, frame=0, reset=0, lastMode=-1;
    // Only redraw the figure on a palette change. The camera, canvas,
    // orbit controls and playback clock all survive the switch.
    function drawFigure(ink:Ink) {
      const diagram=figure(scene,ink);
      const model=title?illustration(scene,ink):undefined;
      const regular = new T.Group(), pulse = new T.Group();
      scene.add(regular,pulse);
      const game=title?undefined:player(regular,props.clock,ink);
      let paint: ReturnType<typeof pulseDrawing> | undefined;
      function update(p: GameProps | LabProps | PulseProps, time: number, dirty: boolean) {
        const isPulse = "pulse" in p;
        dirty ||= pulse.visible !== isPulse;
        pulse.visible = isPulse;
        regular.visible = !isPulse;
        if (!isPulse) return game!.update(p,time,camera,dirty);
        paint ??= pulseDrawing(pulse,ink);
        return paint(p,camera,dirty);
      }
      const picker=game ? surfacePicker(renderer.domElement,camera,ink.target,()=>{
        const p=live.current;
        return "gateSequence" in p || "pulse" in p ? p : {};
      },()=>{dirty=true;}) : undefined;
      if(picker) scene.add(picker.guide);
      const tags=lettering(host,scene);
      return {ink,diagram,model,update,picker,tags,dispose(){
        picker?.dispose();
        tags.dispose();
        release(scene);
      }};
    }
    let figureView=drawFigure(latestInk.current);
    let moving=false;
    let pendingSize:[number,number]|undefined;
    const resize=()=>{
      const {width,height}=host.getBoundingClientRect();
      const dim=Math.min(width,height);
      if(dim<1) return;
      const unit=(title?1.33:cinematic?1.39:1.45)/dim;
      camera.left=-width*unit;
      camera.right=-camera.left;
      camera.bottom=-height*unit;
      camera.top=-camera.bottom;
      camera.updateProjectionMatrix();
      pendingSize=[width,height];
      host.style.setProperty("--label-size",T.MathUtils.clamp(dim/(title?24:30),15,29)+"px");
      dirty=true;
    };
    const observer=new ResizeObserver(resize);
    observer.observe(host);
    resize();

    let lastDraw=0, detailed:boolean|undefined;
    let grabbed=false;
    controls.addEventListener("start",()=>{ grabbed=true; });
    function draw(time:number) {
      const p=live.current;
      if(figureView.ink!==latestInk.current) {
        figureView.dispose();
        figureView=drawFigure(latestInk.current);
        first=dirty=true;
      }
      const {picker,diagram,model,update,tags}=figureView;
      if(!("picking" in p && p.picking)) picker?.hide();
      if(detail.current!==detailed) {
        detailed=detail.current;
        dirty=true;
      }
      if("resetView" in p && p.resetView!==reset) {
        controls.reset();
        reset=p.resetView;
        dirty=true;
      }
      const elapsed=Math.min(.1,(time-lastDraw)/1000);
      lastDraw=time;
      controls.autoRotate=!!(cinematic && "orbit" in p && p.orbit && !grabbed && !reduced.matches);
      controls.autoRotateSpeed=1.75;
      const moved=controls.update(elapsed);
      dirty=moved||dirty;
      if("preview" in p) {
        if(p.preview!==lastMode||first||moving) {
          lastMode=p.preview;
          moving=model!(p.preview,elapsed,first||reduced.matches);
          dirty=true;
        }
      } else dirty=update(p,time,dirty);
      if(dirty) {
        diagram(camera,!!detailed,!("presentation" in p&&p.presentation));
        // Resizing clears the drawing buffer. Paint in the same frame.
        if(pendingSize) {
          renderer.setSize(...pendingSize,false);
          pendingSize=undefined;
        }
        renderer.render(scene,camera);
        tags.draw(camera);
        dirty=first=false;
      }
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return ()=>{
      cancelAnimationFrame(frame);
      props.lensRef.current=null;
      observer.disconnect();
      figureView.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      // Detached canvases can keep a context until garbage collection. Release
      // it now so reopening the copy experiment never evicts the main sphere.
      if (!surface.context.isContextLost()) renderer.forceContextLoss();
    };
  },[]);

  return <div className={"sceneMount"+("picking" in props && props.picking?" selecting":"")} data-testid="bloch-scene" aria-label="Interactive Bloch sphere. Drag to orbit." ref={mount} />;
}
