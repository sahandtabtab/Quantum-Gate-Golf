import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import * as T from "three";
import { surfacePicker, type PickOptions } from "./Picking";
import { FullDetail } from "./Tools";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gateRotation, type GateRotation, type Vec3 } from "./quantum";
import { drawingSurface, type Playback } from "./Scene";
import type { ExperimentMode, ExperimentRun } from "./dynamics";
import { COLORS, CYAN, UP, beam, crystal, dial, glow, glowTexture, labels, line, release, target, world } from "./Optics";
import { atmosphere, sculpture } from "./Radiance";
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
type Props = GameProps | LabProps | MenuProps;

function rotations(sequence:string[], error:number) {
  return sequence.map(name => {
    const {axis,angle}=gateRotation(name);
    return {axis,angle:angle*(1+error)};
  });
}

function player(scene:T.Scene, texture:T.Texture, clock:Playback) {
  const labTrails=new T.Group();
  const axis=dial(false,true);
  const pointer=glow(texture,0xffb852,.45);
  axis.add(pointer);
  const probes=COLORS.map(c=>({ ...beam(c,texture), trail:new T.Group(), ghost:new T.Group() }));
  const mark=target(texture);
  const guide=line([new T.Vector3(),UP],0xff6879,.84,true);
  const grid=labels();
  const base=dial(false);
  const flash=glow(texture,CYAN,2.5);
  const spark=glow(texture,0xafffff,.33);
  const core=glow(texture,CYAN,1.35,.23);
  scene.add(core);
  scene.add(labTrails,base,grid,mark,axis,guide,spark,flash,...probes.flatMap(p=>[p.root,p.trail,p.ghost]));
  let previous: GameProps | undefined;
  let pulses: GateRotation[]=[];
  let tracks: ReturnType<typeof track>[]=[];
  let solvedAt=0;
  let lab: ReturnType<typeof experimentTrace> | undefined;
  let current: ExperimentRun | undefined;
  let progress=-1;
  let scan:number|undefined;

  function resize(extent:number) {
    const size=T.MathUtils.clamp(65/extent,.098,.176);
    grid.children.forEach(obj=>{ if(obj instanceof T.Sprite) obj.scale.set(size*2,size,1); });
  }
  function aim(v:Vec3|null) {
    mark.visible=guide.visible=!!v;
    if (!v) return;
    mark.position.copy(world(v));
    guide.quaternion.setFromUnitVectors(UP,world(v).normalize());
    guide.scale.setScalar(mark.position.length());
  }
  function align(v:Vec3|null, sweep?:number) {
    pointer.visible=sweep!==undefined;
    if(sweep!==undefined) pointer.position.set(1.066*Math.cos(sweep),0,-1.066*Math.sin(sweep));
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
    tracks=(p.probeKeyVectors??[p.keyVectors]).map((states,i)=>track(probes[i].trail,states,pulses,i));
    solvedAt=0;
  }

  function update(p:GameProps|LabProps,time:number,camera:T.Camera,dirty:boolean) {
    if("run" in p) {
      if(p.run!==current) {
        clearTrails();
        previous=undefined;
        current=p.run;
        lab=experimentTrace(labTrails,p.run,texture,p.mode==="interference");
        grid.visible=!p.cinematic;
        aim(p.mode==="interference"||p.cinematic?null:p.target);
        probes[1].root.visible=probes[2].root.visible=flash.visible=false;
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
      if(!previous || p.replayNonce!==previous.replayNonce) {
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
        p.ghostVectors?.forEach((states,i)=>track(probes[i].ghost,states,reference,i,true));
        dirty=true;
      }
      if(p.solved!==previous?.solved) {
        solvedAt=p.solved?time:0;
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
        align((clock.running||p.reviewStep!==null)&&turn?turn.axis:null,turn?.angle*(turns-i));
        grid.visible=!p.presentation;
        dirty=true;
      }
      const age=(time-solvedAt)/970;
      const pulse=solvedAt>0 && age<1 ? Math.sin(Math.PI*age) : 0;
      if(pulse||flash.visible) dirty=true;
      mark.scale.setScalar(1+.45*pulse);
      flash.visible=pulse>0;
      flash.material.opacity=pulse*.6;
      previous=p;
    }
    mark.quaternion.copy(camera.quaternion);
    return dirty;
  }
  return {update,resize};
}

export default function BlochScene(props: Props & {clock:Playback}) {
  const full=useContext(FullDetail);
  const detail=useRef(full);
  const mount=useRef<HTMLDivElement>(null);
  const live=useRef(props);
  useLayoutEffect(()=>{
    live.current=props;
    detail.current=full;
    if("gateSequence" in props) props.clock.sync(props);
  });

  useEffect(()=>{
    const host=mount.current!;
    const title="preview" in live.current;
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,30);
    if(title) camera.position.set(0,.82,5);
    else camera.position.set(3.2,2.25,4.2);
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
    const texture=glowTexture();
    const cinematic="cinematic" in live.current && live.current.cinematic;
    const dust=atmosphere(title||!!cinematic);
    dust.layers.set(1);
    scene.add(dust);
    const vessel=new T.Group();
    vessel.add(crystal(title||!!cinematic));
    scene.add(vessel);
    if(cinematic) {
      const frame=dial(true);
      frame.scale.setScalar(1.075);
      frame.rotation.set(.14,0,-.65);
      scene.add(frame);
    }
    const model=title?sculpture(texture):undefined;
    const game=title?undefined:player(scene,texture,props.clock);
    if(model) vessel.add(model.root);
    const twin=title?vessel.clone():null;
    if(twin) {
      twin.visible=false;
      twin.rotation.y=Math.PI;
      scene.add(twin);
    }
    let split=0;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let dirty=true, first=true, size=1, frame=0, reset=0, lastMode=-1;
    const picker = game ? surfacePicker(renderer.domElement,camera,texture,()=>{
      const p=live.current;
      return "gateSequence" in p ? p : {};
    },()=>{dirty=true;}) : undefined;
    if(picker) scene.add(picker.guide);
    let lastTime=0, seconds=0, settle=0;
    const resize=()=>{
      const {width,height}=host.getBoundingClientRect();
      const dim=Math.min(width,height);
      if(dim<1) return;
      const unit=(title?1.59:cinematic?1.39:1.45)/dim;
      camera.left=-width*unit;
      camera.right=-camera.left;
      camera.bottom=-height*unit;
      camera.top=-camera.bottom;
      camera.updateProjectionMatrix();
      renderer.setSize(width,height,false);
      size=ratio*T.MathUtils.clamp(dim/680,.61,1.5);
      dust.material.uniforms.size.value=size;
      game?.resize(dim);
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
      if(!("picking" in p && p.picking)) picker?.hide();
      if(detail.current!==detailed) {
        detailed=detail.current;
        // Layer 1 is decorative. Changing it leaves the run and orbit intact.
        if(detailed||cinematic) camera.layers.enable(1);
        else camera.layers.disable(1);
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
      if(cinematic&&controls.autoRotate) {
        dust.material.uniforms.time.value+=elapsed;
        dust.rotation.y+=elapsed*.08;
      }
      dirty=moved||dirty;
      if("preview" in p) {
        if(p.preview!==lastMode) {
          lastMode=p.preview;
          settle=reduced.matches?0:60;
          dirty=true;
        }
        if(dirty || settle>0 || (!reduced.matches && time-lastTime>=1000/46)) {
          if(!reduced.matches) seconds+=Math.min((time-lastTime)/1000,.075);
          lastTime=time;
          const ratio=p.preview===8?1:0;
          split+= (ratio-split)*(first||reduced.matches ? 1 : .14);
          if(Math.abs(ratio-split)<.001) split=ratio;
          twin!.visible=split>0;
          // Keep a single WebGL context while the instrument opens into a pair.
          const offset=new T.Vector3(.744,.28,0).applyQuaternion(camera.quaternion);
          vessel.position.copy(offset).multiplyScalar(-split);
          twin!.position.copy(offset).multiplyScalar(split);
          vessel.scale.setScalar(1-.465*split);
          twin!.scale.setScalar(.535*split);
          model!.update(seconds,size*(detailed?1:.87)*(1-.27*split),p.preview,first||reduced.matches);
          dust.material.uniforms.time.value=seconds;
          dust.rotation.y=seconds*.014;
          dirty=true;
          settle--;
        }
      } else dirty=game!.update(p,time,camera,dirty);
      if(dirty) {
        renderer.render(scene,camera);
        dirty=first=false;
      }
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return ()=>{
      cancelAnimationFrame(frame);
      observer.disconnect();
      picker?.dispose();
      controls.dispose();
      release(scene);
      texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      // Detached canvases can keep a context until garbage collection. Release
      // it now so reopening the copy experiment never evicts the main sphere.
      if (!surface.context.isContextLost()) renderer.forceContextLoss();
    };
  },[]);

  return <div className={"sceneMount"+("picking" in props && props.picking?" selecting":"")} data-testid="bloch-scene" aria-label="Interactive Bloch sphere. Drag to orbit." ref={mount} />;
}
