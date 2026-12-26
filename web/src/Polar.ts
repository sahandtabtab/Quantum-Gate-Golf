import type { Ink } from "./ink";
import * as T from "three";
import { examples, polar } from "./coordinates";
import { beam, label, line, world } from "./Optics";

export function illustration(scene:T.Scene, ink:Ink) {
  const vector=beam(ink.probes[0]);
  scene.add(vector.root);
  const state=label(scene,"|ψ⟩",ink.probes[0]);
  const {target:gold, phase:mint}=ink;
  const thetaTag=label(scene,"θ",gold);
  const phiTag=label(scene,"φ",mint);
  function curve(color:string,dashed=false) {
    const count=dashed?1:64;
    const stroke=line(Array.from({length:count+1},()=>new T.Vector3()),color,dashed?.72:1,dashed);
    stroke.frustumCulled=false;
    scene.add(stroke);
    return (point:(s:number)=>T.Vector3)=>{
      const attr=stroke.geometry.getAttribute("position");
      for(let i=0;i<=count;i++) {
        const p=point(i/count);
        attr.setXYZ(i,p.x,p.y,p.z);
      }
      attr.needsUpdate=true;
      if(dashed) stroke.computeLineDistances();
    };
  }
  const inclination=curve(gold), azimuth=curve(mint);
  const foot=curve(ink.ink,true), vertical=curve(ink.ink,true);
  let theta=0,phi=0;
  return (mode:number,dt:number,instant:boolean)=>{
    const [a,b]=examples[mode]??examples[0];
    const blend=instant?1:1-Math.exp(-dt*8);
    theta+=(a*Math.PI/180-theta)*blend;
    phi+=(b*Math.PI/180-phi)*blend;
    const v=polar(theta,phi), tip=world(v);
    const projection=new T.Vector3(tip.x,0,tip.z);
    vector.point(v);
    state.position.copy(tip).multiplyScalar(1.19);
    inclination(t=>world(polar(theta*t,phi)).multiplyScalar(.31));
    azimuth(t=>world(polar(Math.PI/2,phi*t)).multiplyScalar(.46));
    thetaTag.position.copy(world(polar(theta/2,phi))).multiplyScalar(.41);
    phiTag.position.copy(world(polar(Math.PI/2,phi/2))).multiplyScalar(.69);
    vertical(t=>projection.clone().lerp(tip,t));
    foot(t=>projection.clone().multiplyScalar(t));
    return Math.abs(theta-a*Math.PI/180)+Math.abs(phi-b*Math.PI/180)>1e-5;
  };
}
