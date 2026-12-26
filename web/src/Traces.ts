import * as T from "three";
import type { ExperimentFrame, ExperimentRun } from "./dynamics";
import { rotateBlochVector, type GateRotation, type Vec3 } from "./quantum";
import { COLORS, CYAN, glow, line, world } from "./Optics";

// Keep the curve parameter in physical time. Arc-length reparameterisation
// would desynchronise points along the path from the pulse sequence.
class TimedCurve extends T.Curve<T.Vector3> {
  constructor(private at: (u: number) => T.Vector3) { super(); }
  getPoint(t: number) { return this.at(t); }
  getPointAt(t: number) { return this.at(t); }
}

function ribbon(parent: T.Group, at: (t: number) => T.Vector3, color: number, n: number) {
  const arc = new TimedCurve(at);
  const layers = [[.008,1],[.019,.31],[.041,.097]].map(([r,a], i) => {
    const mat = new T.MeshBasicMaterial({
      color, opacity:a, transparent:true, depthWrite:false,
      blending: i ? T.AdditiveBlending : T.NormalBlending,
    });
    const geometry = new T.TubeGeometry(arc,n,r,6,false);
    const tube = new T.Mesh(geometry,mat);
    tube.renderOrder = i+2;
    parent.add(tube);
    return tube;
  });
  return (t: number) => {
    for (const tube of layers) {
      tube.visible = t>0;
      tube.geometry.setDrawRange(0, Math.round(n*t)*36);
    }
  };
}

export function track(parent: T.Group, states: Vec3[], rotations: GateRotation[], probe: number, ghost = false) {
  const color = COLORS[probe];
  const reveal = rotations.map((rotation,i) => {
    const point = (t: number) => world(rotateBlochVector(states[i],rotation,t));
    const n = Math.min(1024,Math.max(36,Math.ceil(50*Math.abs(rotation.angle))));
    if (Math.abs(rotation.angle) < 1e-9 || world(states[i]).cross(world(rotation.axis)).lengthSq() < 1e-12) return;
    if (ghost) {
      const path = line(Array.from({length:n+1},(_,j) => point(j/n).multiplyScalar(1.026)),[0xcceeff,0xffd580,0xf4c3ff][probe],.9,true);
      parent.add(path);
      return;
    }
    return ribbon(parent,point,color,n);
  });
  if (ghost) {
    const end = world(states.at(-1)!);
    parent.add(line([new T.Vector3(),end],color,.75,true));
    const socket = new T.Mesh(new T.OctahedronGeometry(.049), new T.MeshBasicMaterial({color,wireframe:true}));
    socket.position.copy(end);
    parent.add(socket);
  }
  return (turns: number) => {
    const i=Math.floor(turns);
    reveal.forEach((fn,k) => fn?.(Math.max(0,Math.min(1,turns-k))));
    return i >= rotations.length ? states.at(-1)! : rotateBlochVector(states[i], rotations[i], turns-i);
  };
}

// One vertex per ensemble member. The short individual streaks make the
// direction and spread intelligible even if the mean has shrunk to zero.
export function experimentTrace(parent: T.Group, run: ExperimentRun, texture: T.Texture, interference: boolean) {
  const n = 160;
  const frames = Array.from({length:n+1},(_,i) => run.at(i/n));
  const means = frames.map(f => world(f.mean));
  const average = line(means,CYAN,1);
  average.renderOrder=3;
  parent.add(average);
  // Building a tube across a stationary interval would give undefined normals.
  const samples = frames[0].vectors.length;
  const cloud = samples > 1;
  const colorA = new T.Color(0xffb061), colorB = new T.Color(0xb58bff);
  const tint = Array.from({length:samples},(_,i) => {
    const d=i/Math.max(1,samples-1)*2-1;
    return new T.Color(CYAN).lerp(d<0?colorA:colorB,Math.abs(d));
  });
  const geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(samples*3),3);
  geo.setAttribute("position",pos);
  geo.setAttribute("color",new T.Float32BufferAttribute(tint.flatMap(c=>c.toArray()),3));
  const stars=new T.Points(geo,new T.PointsMaterial({size:17,sizeAttenuation:false,map:texture,vertexColors:true,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending}));
  stars.frustumCulled=false;
  stars.renderOrder=5;
  stars.visible=cloud;
  parent.add(stars);
  const streaks:T.Line[]=[];
  if(cloud) {
    for(let k=0;k<samples;k+=Math.max(1,Math.floor(samples/24))) {
      const stroke=line(frames.map(f=>world(f.vectors[k])),tint[k].getHex(),.51);
      parent.add(stroke);
      streaks.push(stroke);
    }
  }
  const halo=glow(texture,CYAN,.6);
  parent.add(halo);
  const phaseGroup = new T.Group();
  if (interference) {
    for (const sign of [1,-1]) {
      const channel = glow(texture,sign===1?CYAN:0xffae6e,.8);
      channel.position.x=1.09*sign;
      phaseGroup.add(channel);
    }
    parent.add(phaseGroup);
  }
  return (frame:ExperimentFrame,t:number,camera:T.Camera) => {
    const step=Math.floor(t*n);
    average.geometry.setDrawRange(0,step+1);
    halo.position.copy(world(frame.mean));
    halo.material.opacity=.48;
    if (cloud) {
      frame.vectors.forEach(([x,y,z],i)=>pos.setXYZ(i,x,z,-y));
      pos.needsUpdate=true;
      for(const path of streaks) {
        const length = Math.min(14,step);
        path.geometry.setDrawRange(step-length,length+1);
      }
    }
    if(interference) {
      phaseGroup.quaternion.copy(camera.quaternion);
      phaseGroup.children.forEach((child,i)=>{
        const weight=i===0?frame.probability:1-frame.probability;
        (child as T.Sprite).material.opacity=weight;
        child.scale.setScalar(.5+.72*weight);
      });
    }
  };
}
