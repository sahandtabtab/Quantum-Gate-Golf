import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import * as T from "three";
import { FullDetail } from "./Tools";
import { drawingSurface } from "./Scene";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { COLORS, UP, beam, crystal, dial, glow, glowTexture, labels, line, release, target, world } from "./Optics";
import { atmosphere } from "./Radiance";
import { pairFrame, type PairRun, type PairState, type Basis } from "./pairs";
import type { Vec3 } from "./quantum";
import { experimentPath } from "./Traces";

export type PairProps = {
  run: PairRun;
  progress: number;
  resetView: number;
  orbit?: boolean;
  target: PairState | null;
  bases: [Basis,Basis];
  measurementAxes?: [Vec3, Vec3];
};

const distance = 1.59;
const directions: Record<Basis,Vec3> = { X:[1,0,0], Y:[0,1,0], Z:[0,0,1] };

// Concurrence controls the width and brightness of the link. The decorative
// strands have no preferred direction and represent no exchange of signals.
function link(texture:T.Texture) {
  const group=new T.Group();
  const vertices=[];
  const count=18000;
  for (let j=0;j<count;j++) {
    const u=(j+.5)/count;
    const v=Math.sin(j*21.543)*Math.cos(j*3.925);
    vertices.push(u,v,j%10);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  const material=new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{time:{value:0},amount:{value:0},scale:{value:1},dist:{value:distance},detail:{value:0}},
    vertexShader:`
      uniform float time,amount,scale,dist,detail;
      varying vec4 light;
      void main() {
        float t=position.x, f=position.y;
        float wave=position.z*3.14159*.2;
        float a=12.56637*t+wave+time;
        float curve=sin(3.14159*t);
        float h=amount*curve*(.18+.065*cos(6.283*t+time)+.12*f*f);
        float angle=a+f*.7;
        vec3 p=vec3(dist*(2.*t-1.),h*cos(angle),h*sin(angle));
        p.y+=amount*.066*curve*sin(wave*2.+time+t*12.56);
        float size=1.2+f*f*3.3;
        float alpha=(.16+.42*cos(angle)*cos(angle))*(.29+.71*curve);
        if (detail<.5) {
          // Counter-rotating, tapered filaments leave the detector axes visible.
          float phase=9.42478*t+wave+.52*sin(time);
          float ribbon=amount*curve*(.117+.036*cos(time*1.3+6.283*t)+.038*f*f*f);
          p.y=ribbon*sin(phase);
          p.z=ribbon*cos(phase);
          alpha=(.09+.19*pow(abs(cos(wave)),6.))*(.52+.48*curve);
          size=1.46+f*f*1.4;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=scale*size;
        vec3 tint=mix(vec3(.07,.79,1.),vec3(1.,.55,.16),smoothstep(.13,.87,t));
        tint=mix(tint,vec3(.69,.34,1.),pow(curve,5.));
        light=vec4(tint,amount*alpha);
      }`,
    fragmentShader:`
      varying vec4 light;
      void main() {
        float d=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(light.rgb,light.a*max(0.,1.-d*d));
      }`,
  });
  const points=new T.Points(geometry,material);
  points.frustumCulled=false;
  points.renderOrder=5;
  const flare=glow(texture,0xc79eff,1.15);
  flare.scale.set(2.7,1,1);
  group.add(points,flare);
  return {
    group,
    update(amount:number, seconds:number, scale:number, full:boolean) {
      group.visible=amount>1e-5;
      material.uniforms.time.value=seconds;
      material.uniforms.amount.value=amount;
      material.uniforms.scale.value=scale;
      material.uniforms.detail.value=full ? 1 : 0;
      flare.material.opacity=(full ? .58 : .32)*amount;
    }
  };
}

function qubit(index:number,texture:T.Texture) {
  const color=COLORS[index];
  const root=new T.Group();
  const local=beam(color,texture);
  const grid=labels();
  const drive=dial(false,true);
  const marker=target(texture);
  const trace=new T.Group();
  const measurement=new T.Group();
  const pole=line([UP.clone().multiplyScalar(-1.09),UP.clone().multiplyScalar(1.09)],color,.99,true);
  const halo=glow(texture,color,.49,.7);
  halo.position.y=1;
  const ring=new T.Mesh(new T.TorusGeometry(.054,.005,6,36),new T.MeshBasicMaterial({color}));
  ring.rotation.x=Math.PI/2;
  ring.position.y=1;
  const ray=line([new T.Vector3(),UP],color,.9);
  measurement.add(pole,halo,ring,ray);
  const light=glow(texture,color,.8);
  const mist=glow(texture,color,3.6,.18);
  root.add(crystal(false),dial(false),local.root,grid,drive,marker,light,mist,trace,measurement);
  let last:PairRun|undefined;
  let reveal:((t:number)=>void)|undefined;
  return {
    root,
    update(p:PairProps, value:Vec3, axis:Vec3|null, goal:Vec3|null, camera:T.Camera, strength:number) {
      local.point(value);
      marker.quaternion.copy(camera.quaternion);
      marker.visible=!!goal;
      if(goal) marker.position.copy(world(goal));
      drive.visible=!!axis&&p.progress>0&&p.progress<1;
      if(axis) drive.quaternion.setFromUnitVectors(UP,world(axis).normalize());
      measurement.quaternion.setFromUnitVectors(UP,world(p.measurementAxes?.[index] ?? directions[p.bases[index]]));
      ray.visible=!!p.measurementAxes;
      halo.scale.setScalar(p.measurementAxes ? .93 : .49);
      ring.scale.setScalar(p.measurementAxes ? 1.6 : 1);
      light.material.opacity=.31+.57*strength;
      mist.material.opacity=.11+.19*strength;
      if(p.run!==last) {
        release(trace);
        last=p.run;
        reveal=p.run.duration>0 ? experimentPath(trace,t=>{
          const f=p.run.at(t);
          return world(index?f.b:f.a);
        },color) : undefined;
      }
      reveal?.(p.progress);
    },
    resize(radius:number) {
      const height=T.MathUtils.clamp(20/radius,.122,.235);
      grid.children.forEach(item=>{
        if(item instanceof T.Sprite) item.scale.set(2*height,height,1);
      });
    }
  };
}

export default function PairView(props:PairProps) {
  const full=useContext(FullDetail);
  const detail=useRef(full);
  const mount=useRef<HTMLDivElement>(null);
  const live=useRef(props);
  useLayoutEffect(()=>{live.current=props;detail.current=full;});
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
    camera.position.set(3.3,2.6,4.3);
    camera.lookAt(0,0,0);
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.enableDamping=true;
    controls.enableZoom=false;
    controls.enablePan=false;
    controls.rotateSpeed=.62;
    const texture=glowTexture();
    const spins=[qubit(0,texture),qubit(1,texture)];
    const joint=link(texture);
    const stars=atmosphere(false);
    stars.scale.setScalar(1.57);
    stars.layers.set(1);
    scene.add(stars,joint.group,...spins.map(x=>x.root));
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let dirty=true, scale=1;
    const resize=()=>{
      const {width,height}=host.getBoundingClientRect();
      if(!width||!height) return;
      const radius=Math.min(width/6.09,height/3.06);
      camera.right=width/(2*radius);
      camera.left=-camera.right;
      camera.top=height/(2*radius);
      camera.bottom=-camera.top;
      camera.updateProjectionMatrix();
      spins.forEach(spin=>spin.resize(radius));
      host.style.setProperty("--pair-offset",distance*radius+"px");
      renderer.setSize(width,height,false);
      scale=ratio*T.MathUtils.clamp(radius/131,.63,1.7);
      stars.material.uniforms.size.value=scale;
      dirty=true;
    };
    const observer=new ResizeObserver(resize);
    observer.observe(host);
    resize();
    let frame=0, last=0, tick=0;
    let touched=false, detailed:boolean|undefined;
    controls.addEventListener("start",()=>{touched=true;});
    let prev:PairProps|undefined;
    let reference:ReturnType<typeof pairFrame>|null=null;
    function draw(now:number) {
      const p=live.current;
      if(detailed!==detail.current) {
        detailed=detail.current;
        if(detailed||p.orbit!==undefined) camera.layers.enable(1);
        else camera.layers.disable(1);
        dirty=true;
      }
      if(p.resetView!==prev?.resetView) controls.reset();
      if(!prev||p.target!==prev.target) reference=p.target ? pairFrame(p.target) : null;
      const changed=p.run!==prev?.run || p.progress!==prev.progress || p.resetView!==prev.resetView ||
        p.target!==prev.target || p.measurementAxes!==prev.measurementAxes || p.bases[0]!==prev.bases[0] || p.bases[1]!==prev.bases[1];
      controls.autoRotate=!!p.orbit&&!touched&&!reduced.matches;
      controls.autoRotateSpeed=1.15;
      const moved=controls.update(Math.min(.1,(now-tick)/1000));
      tick=now;
      const animate=joint.group.visible&&p.orbit!==false&&!reduced.matches&&now-last>32;
      if(dirty||changed||moved||animate) {
        const f=p.run.at(p.progress);
        const strength=f.concurrence;
        // Lock the two centres in screen space. Orbiting rotates both local
        // frames identically, never putting one qubit behind the other.
        spins.forEach((spin,i)=>{
          spin.root.position.set((i?1:-1)*distance,0,0).applyQuaternion(camera.quaternion);
          spin.update(p,i?f.b:f.a,i?f.axisB:f.axisA,reference?(i?reference.b:reference.a):null,camera,strength);
        });
        joint.group.quaternion.copy(camera.quaternion);
        joint.update(strength,reduced.matches?0:now*.00072,scale,detailed||p.orbit!==undefined);
        renderer.render(scene,camera);
        dirty=false;
        last=now;
      }
      prev=p;
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return ()=>{
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      release(scene);
      texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  },[]);
  return <div className="sceneMount pairMount" data-testid="pair-scene"
    aria-label="Reduced states of qubits A and B. Drag to orbit both." ref={mount}>
    {["A","B"].map((tag,i)=><span key={tag} style={{position:"absolute",pointerEvents:"none",top:"2%",zIndex:1,
      fontSize:13,letterSpacing:".08em",fontWeight:650,transform:"translateX(-50%)",
      color:i?"#ffc26d":"#83e4ff",left:"calc(50% "+(i?"+":"-")+" var(--pair-offset))"}}>{tag}</span>)}
  </div>;
}
