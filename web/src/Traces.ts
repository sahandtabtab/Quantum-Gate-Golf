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
    if(i===2) tube.layers.set(1);
    parent.add(tube);
    return tube;
  });
  const mist = filament(at, color, n);
  parent.add(mist);
  return (t: number) => {
    mist.visible = t>0;
    mist.geometry.setDrawRange(0,Math.round(n*6*t));
    for (const tube of layers) {
      tube.visible = t>0;
      tube.geometry.setDrawRange(0, Math.round(n*t)*36);
    }
  };
}

// The magnitude of a reduced state can change or reach zero. A sampled
// path avoids singular Frenet frames along a stationary or reversing segment.
export function experimentPath(parent:T.Group, at:(t:number)=>T.Vector3, color:number) {
  const n=192;
  const samples=Array.from({length:n+1},(_,i)=>at(i/n));
  if(samples.every(p=>p.distanceToSquared(samples[0])<1e-10)) return;
  const curve=line(samples,color,1);
  curve.renderOrder=3;
  const mist=filament(t=>samples[Math.floor(n*t)],color,n);
  parent.add(curve,mist);
  return (t:number)=>{
    const step=Math.floor(t*n);
    curve.geometry.setDrawRange(0,step+1);
    mist.geometry.setDrawRange(0,step*6);
  };
}

// Sample a deterministic diffuse halo around the exact centreline. Keeping
// vertex order chronological also makes the effect reversible when scrubbing.
function filament(at: (t:number)=>T.Vector3, color:number, n:number) {
  const count=n*6;
  const vertices=new Float32Array(count*3);
  let seed=13817;
  const random=()=> (seed=Math.imul(seed,48271)>>>0)/4294967296;
  for(let i=0;i<count;i++) {
    const p=at(i/count);
    const jitter=random()**2*.19;
    vertices.set([p.x+(random()-.5)*jitter,p.y+(random()-.5)*jitter,p.z+(random()-.5)*jitter],i*3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.BufferAttribute(vertices,3));
  const dust=new T.Points(geo,new T.PointsMaterial({
    color, transparent:true, depthWrite:false, opacity:.43, size:1.38, sizeAttenuation:false, blending:T.AdditiveBlending,
  }));
  dust.renderOrder=4;
  dust.layers.set(1);
  return dust;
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
  const dots = filament(t => means[Math.floor(n*t)],CYAN,n);
  parent.add(dots);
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
  // Normal blending keeps the offset colours visible when spins coincide.
  const stars=new T.Points(geo,new T.PointsMaterial({size:16,sizeAttenuation:false,map:texture,
    vertexColors:true,transparent:true,depthWrite:false,depthTest:false}));
  stars.frustumCulled=false;
  stars.renderOrder=5;
  stars.visible=cloud;
  parent.add(stars);
  const streaks:T.Line[]=[];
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
    for(let k=0;k<samples;k+=Math.max(1,Math.floor(samples/24))) {
      const stroke=line(frames.map(f=>world(f.vectors[k])),tint[k].getHex(),.22);
      parent.add(stroke);
      streaks.push(stroke);
    }
  }
  const halo=glow(texture,CYAN,.6);
  parent.add(halo);
  // Both port meters stay in the camera plane. The angular length of the
  // illuminated segment is proportional to the output probability.
  const phaseGroup = new T.Group();
  const ports = interference ? [-1,1].map(sign => {
    const color = sign===1 ? CYAN : 0xffae6e;
    const at=(t:number) => {
      const a=(t-.5)*1.17;
      return new T.Vector3(1.23*sign*Math.cos(a),1.23*Math.sin(a),0);
    };
    const channel=glow(texture,color,.8);
    const back=line(Array.from({length:100},(_,i)=>at(i/99)),color,.4);
    const illuminate=ribbon(phaseGroup,at,color,96);
    phaseGroup.add(back,channel);
    return (probability:number) => {
      const weight=sign>0?probability:1-probability;
      illuminate(weight);
      channel.position.copy(at(weight));
      channel.material.opacity=Math.sqrt(weight);
      channel.scale.setScalar(.35+.61*weight);
    };
  }) : [];
  parent.add(phaseGroup);
  const cursor = new T.Group();
  const focus = new T.Mesh(new T.OctahedronGeometry(.034),new T.MeshBasicMaterial({color:0xffda7a}));
  focus.position.y=1;
  const flare = glow(texture,0xffb760,.37);
  flare.position.y=1;
  cursor.add(focus,flare,line([new T.Vector3(),new T.Vector3(0,1,0)],0xffce76,1,true));
  parent.add(cursor);
  return (frame:ExperimentFrame,t:number,camera:T.Camera,scan?:number) => {
    cursor.visible=scan!==undefined&&!interference;
    const phi=((scan??180)-180)*Math.PI/180;
    if (cursor.visible) {
      const vector=cloud ? world(frame.vectors[scan!]) : world([Math.sin(phi),0,Math.cos(phi)]);
      cursor.scale.setScalar(vector.length());
      cursor.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vector.normalize());
    }
    const step=Math.floor(t*n);
    average.geometry.setDrawRange(0,step+1);
    dots.visible=run.duration>0&&!cloud&&t>0;
    dots.geometry.setDrawRange(0,step*6);
    halo.position.copy(world(frame.mean));
    halo.material.opacity=.48;
    if (cloud) {
      frame.vectors.forEach(([x,y,z],i)=>pos.setXYZ(i,x,z,-y));
      pos.needsUpdate=true;
      for(let i=0;i<=fanCount;i++) {
        const [x,y,z]=frame.vectors[Math.round(i*(samples-1)/fanCount)];
        endpoints.setXYZ(i*2+1,x,z,-y);
      }
      endpoints.needsUpdate=true;
      for(const path of streaks) {
        const length = Math.min(14,step);
        path.geometry.setDrawRange(step-length,length+1);
      }
    }
    if(interference) {
      phaseGroup.quaternion.copy(camera.quaternion);
      const bright=(1+frame.overlap.re*Math.cos(phi)+frame.overlap.im*Math.sin(phi))/2;
      for(const port of ports) port(T.MathUtils.clamp(bright,0,1));
    }
  };
}
