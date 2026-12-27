import type { Ink } from "./ink";
import * as T from "three";
import type { ExperimentFrame, ExperimentRun } from "./dynamics";
import { rotateBlochVector, type GateRotation, type Vec3 } from "./quantum";
import { line, world } from "./Optics";

// Keep the curve parameter in physical time. Arc-length reparameterisation
// would desynchronise points along the path from the pulse sequence.
class TimedCurve extends T.Curve<T.Vector3> {
  constructor(private at: (u: number) => T.Vector3) { super(); }
  getPoint(t: number) { return this.at(t); }
  getPointAt(t: number) { return this.at(t); }
}

function ribbon(parent: T.Group, at: (t: number) => T.Vector3, color: string, n: number) {
  const arc = new TimedCurve(at);
  const geometry = new T.TubeGeometry(arc,n,.006,6,false);
  const tube = new T.Mesh(geometry,new T.MeshBasicMaterial({color, transparent:true, depthWrite:false}));
  tube.renderOrder=2;
  parent.add(tube);
  return (t: number) => {
    tube.visible=t>0;
    geometry.setDrawRange(0,Math.round(n*t)*36);
  };
}

// The magnitude of a reduced state can change or reach zero. A sampled
// path avoids singular Frenet frames along a stationary or reversing segment.
export function experimentPath(parent:T.Group, at:(t:number)=>T.Vector3, color:string) {
  const n=192;
  const samples=Array.from({length:n+1},(_,i)=>at(i/n));
  if(samples.every(p=>p.distanceToSquared(samples[0])<1e-10)) return;
  const curve=line(samples,color,1);
  curve.renderOrder=3;
  parent.add(curve);
  return (t:number)=>curve.geometry.setDrawRange(0,Math.floor(t*n)+1);
}

export function track(parent: T.Group, states: Vec3[], rotations: GateRotation[], probe: number, ink: Ink, ghost = false) {
  const color = ink.probes[probe];
  const reveal = rotations.map((rotation,i) => {
    const point = (t: number) => world(rotateBlochVector(states[i],rotation,t));
    const n = Math.min(1024,Math.max(36,Math.ceil(50*Math.abs(rotation.angle))));
    if (Math.abs(rotation.angle) < 1e-9 || world(states[i]).cross(world(rotation.axis)).lengthSq() < 1e-12) return;
    if (ghost) {
      const path = line(Array.from({length:n+1},(_,j) => point(j/n)),ink.pinned[probe],.9,true);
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
// Both the lab and the free editor stream member positions through these buffers.
export function ensembleCloud(parent: T.Group, samples: number, ink: Ink) {
  const [state,warm,violet] = ink.probes;
  const cloud = samples > 1;
  const colorA = new T.Color(warm), colorB = new T.Color(violet);
  const tint = Array.from({length:samples},(_,i) => {
    const d=i/Math.max(1,samples-1)*2-1;
    return new T.Color(state).lerp(d<0?colorA:colorB,Math.abs(d));
  });
  const geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(samples*3),3);
  geo.setAttribute("position",pos);
  geo.setAttribute("color",new T.Float32BufferAttribute(tint.flatMap(c=>c.toArray()),3));
  // Normal blending keeps the offset colours visible when spins coincide.
  const members=new T.Points(geo,new T.PointsMaterial({size:3,sizeAttenuation:false,
    vertexColors:true,transparent:true,depthWrite:false,depthTest:false}));
  members.frustumCulled=false;
  members.renderOrder=5;
  members.visible=cloud;
  parent.add(members);
  const fanCount=40;
  const rays=new T.BufferGeometry();
  const endpoints=new T.BufferAttribute(new Float32Array(6*(fanCount+1)),3);
  const colors=new T.BufferAttribute(new Float32Array(6*(fanCount+1)),3);
  rays.setAttribute("position",endpoints);
  rays.setAttribute("color",colors);
  const spokes=new T.LineSegments(rays,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.54,depthWrite:false}));
  spokes.frustumCulled=false;
  spokes.renderOrder=2;
  spokes.visible=cloud;
  parent.add(spokes);
  if(cloud) {
    for(let i=0;i<=fanCount;i++) {
      const c=tint[Math.round(i*(samples-1)/fanCount)];
      colors.setXYZ(i*2+1,c.r,c.g,c.b);
      colors.setXYZ(i*2,c.r*.04,c.g*.04,c.b*.04);
    }
  }
  return { tint, move(vectors: Vec3[]) {
    vectors.forEach(([x,y,z],i)=>pos.setXYZ(i,x,z,-y));
    pos.needsUpdate=true;
    for(let i=0;i<=fanCount;i++) {
      const [x,y,z]=vectors[Math.round(i*(samples-1)/fanCount)];
      endpoints.setXYZ(i*2+1,x,z,-y);
    }
    endpoints.needsUpdate=true;
  } };
}

export function experimentTrace(parent: T.Group, run: ExperimentRun, showPorts: boolean, ink: Ink) {
  const [state,warm] = ink.probes;
  const n = 160;
  const frames = Array.from({length:n+1},(_,i) => run.at(i/n));
  const means = frames.map(f => world(f.mean));
  const average = line(means,state,1);
  average.renderOrder=3;
  parent.add(average);
  // Building a tube across a stationary interval would give undefined normals.
  const samples = frames[0].vectors.length;
  const cloud = samples > 1;
  const streaks:T.Line[]=[];
  const ensemble=ensembleCloud(parent,samples,ink);
  if(cloud) {
    const { tint }=ensemble;
    for(let k=0;k<samples;k+=Math.max(1,Math.floor(samples/24))) {
      const stroke=line(frames.map(f=>world(f.vectors[k])),tint[k].getHex(),.22);
      parent.add(stroke);
      streaks.push(stroke);
    }
  }
  // Only the showcase uses bars. The lab has a labeled interferometer.
  const phaseGroup = new T.Group();
  const ports = showPorts ? [-1,1].map(sign => {
    const color = sign===1 ? state : warm;
    const at=(t:number)=>new T.Vector3(1.17*sign,t-.5,0);
    const back=line(Array.from({length:100},(_,i)=>at(i/99)),color,.4);
    const illuminate=ribbon(phaseGroup,at,color,96);
    phaseGroup.add(back);
    return (probability:number) => {
      const weight=sign>0?probability:1-probability;
      illuminate(weight);
    };
  }) : [];
  parent.add(phaseGroup);
  const cursor = new T.Group();
  const focus = new T.Mesh(new T.OctahedronGeometry(.034),new T.MeshBasicMaterial({color:ink.target}));
  focus.position.y=1;
  cursor.add(focus,line([new T.Vector3(),new T.Vector3(0,1,0)],ink.target,1,true));
  parent.add(cursor);
  return (frame:ExperimentFrame,t:number,camera:T.Camera,scan?:number) => {
    cursor.visible=scan!==undefined;
    const phi=((scan??180)-180)*Math.PI/180;
    if (cursor.visible) {
      const vector=cloud ? world(frame.vectors[scan!]) : world([Math.sin(phi),0,Math.cos(phi)]);
      cursor.scale.setScalar(vector.length());
      cursor.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vector.normalize());
    }
    const step=Math.floor(t*n);
    average.geometry.setDrawRange(0,step+1);
    if (cloud) {
      ensemble.move(frame.vectors);
      for(const path of streaks) {
        const length = Math.min(14,step);
        path.geometry.setDrawRange(step-length,length+1);
      }
    }
    if(showPorts) {
      phaseGroup.quaternion.copy(camera.quaternion);
      for(const port of ports) port(frame.probability);
    }
  };
}
