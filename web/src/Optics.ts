import type { Ink } from "./ink";
import * as T from "three";
import { typeset, latex } from "./Tex";
import type { Vec3 } from "./quantum";

export const TAU = Math.PI * 2;
export const UP = new T.Vector3(0, 1, 0);
export const world = ([x, y, z]: Vec3) => new T.Vector3(x, z, -y);

export function release(root: T.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Line || obj instanceof T.Sprite) {
      obj.geometry.dispose();
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        mat.map?.dispose();
        mat.dispose();
      }
    }
  });
  root.clear();
}

export function line(points: T.Vector3[], color: T.ColorRepresentation, opacity: number, dashed = false) {
  const geometry = new T.BufferGeometry().setFromPoints(points);
  const options = { color, opacity, transparent: true, depthWrite: false };
  const material = dashed ? new T.LineDashedMaterial({ ...options, dashSize: .035, gapSize: .028 }) : new T.LineBasicMaterial(options);
  const path = new T.Line(geometry, material);
  if (dashed) path.computeLineDistances();
  return path;
}

// In an orthographic view the apparent contour is the great circle in
// the camera plane. Its radius is exactly the same as every pure state.
function sphere(stroke:string) {
  const disk = new T.Mesh(new T.CircleGeometry(1,256), new T.MeshBasicMaterial({
    color: stroke, transparent:true, opacity:.031, depthWrite:false,
  }));
  const outline = line(Array.from({length:257},(_,i) =>
    new T.Vector3(Math.cos(i*TAU/256),Math.sin(i*TAU/256),0)),stroke,.91);
  disk.add(outline);
  disk.renderOrder=-3;
  outline.renderOrder=-2;
  return disk;
}

// Split a coordinate great circle at the two limb crossings in camera
// space, so the hidden half stays dashed even when the user orbits.
function section(normal:T.Vector3, opacity:number, stroke:string) {
  const group=new T.Group();
  const half=(sign:number)=>Array.from({length:129},(_,i)=>{
    const a=i*Math.PI/128;
    return new T.Vector3(Math.cos(a),sign*Math.sin(a),0);
  });
  const front=line(half(1),stroke,opacity);
  const back=line(half(-1),stroke,opacity*.7,true);
  group.add(front,back);
  return {group, face(view:T.Vector3) {
    const x=new T.Vector3().crossVectors(view,normal).normalize();
    // A face-on section coincides with the outline.
    group.visible=x.lengthSq()>.5;
    if(group.visible) group.quaternion.setFromRotationMatrix(
      new T.Matrix4().makeBasis(x,new T.Vector3().crossVectors(normal,x),normal));
  }};
}

export function label(parent:T.Object3D, text:string, color:string) {
  const anchor=new T.Object3D();
  const tag=document.createElement("span");
  tag.className="plotLabel";
  tag.style.color=color;
  tag.setAttribute("aria-hidden","true");
  tag.dataset.label=text;
  typeset(tag,latex(text));
  anchor.userData.tag=tag;
  parent.add(anchor);
  return anchor;
}

// Labels use the exact same orthographic projection as the geometry.
// Update screen positions only when a frame is actually drawn.
export function lettering(host:HTMLElement, scene:T.Scene) {
  const layer=document.createElement("div");
  layer.className="plotLabels";
  const tags:HTMLElement[]=[];
  scene.traverse(o=>{
    if(o.userData.tag) {
      tags.push(o.userData.tag);
      layer.appendChild(o.userData.tag);
    }
  });
  host.appendChild(layer);
  return {dispose:()=>layer.remove(), draw(camera:T.Camera) {
    for(const el of tags) el.hidden=true;
    const placed:T.Vector3[]=[];
    scene.traverseVisible(obj=>{
      const tag:HTMLElement|undefined=obj.userData.tag;
      if(!tag) return;
      const p=obj.getWorldPosition(new T.Vector3()).project(camera);
      if(Math.abs(p.x)>.98||Math.abs(p.y)>.98||placed.some(v=>Math.abs(p.x-v.x)<.078&&Math.abs(p.y-v.y)<.1)) return;
      placed.push(p);
      tag.hidden=false;
      tag.style.left=(50+50*p.x)+"%";
      tag.style.top=(50-50*p.y)+"%";
    });
  }};
}

export function figure(parent:T.Group|T.Scene, {ink:stroke}:Ink) {
  const disk=sphere(stroke);
  const grid=new T.Group();
  const sections=[section(UP,.86,stroke),section(world([1,0,0]),.31,stroke),section(world([0,1,0]),.31,stroke)];
  for(const part of sections) grid.add(part.group);
  const axes=[UP, world([1,0,0]), world([0,1,0])].map((direction,index)=>{
    const axis=new T.Group();
    const arrow=new T.Mesh(new T.ConeGeometry(.016,.071,16),new T.MeshBasicMaterial({color:stroke}));
    arrow.position.y=1.08;
    axis.add(arrow,line([new T.Vector3(),UP.clone().multiplyScalar(1.07)],stroke,.82),
      line([new T.Vector3(),UP.clone().negate()],stroke,.48,true));
    axis.quaternion.setFromUnitVectors(UP,direction);
    label(axis,["|0⟩","x","y"][index],stroke).position.y=1.225;
    if(index===0) label(axis,"|1⟩",stroke).position.y=-1.19;
    grid.add(axis);
    return {direction,axis};
  });
  parent.add(disk,grid);
  return (camera:T.Camera, full:boolean, show:boolean, equatorOnly=false)=>{
    disk.quaternion.copy(camera.quaternion);
    grid.visible=show;
    if(!show) return;
    const view=new T.Vector3(0,0,1).applyQuaternion(camera.quaternion);
    sections.forEach((s,i)=>{
      if(!i||full) s.face(view);
      else s.group.visible=false;
    });
    for(const {direction,axis} of axes) {
      const sin=Math.sqrt(Math.max(0,1-direction.dot(view)**2));
      axis.visible=!equatorOnly && sin>.18;
      // Keep type clear of the projected contour as the camera turns.
      for(const tag of axis.children) {
        if(!tag.userData.tag) continue;
        const r=1.24*sin;
        tag.position.y=Math.sign(tag.position.y)*(r>.9&&r<1.115?1.115/sin:1.24);
      }
    }
  };
}

export function rotationAxis({axis}: Ink) {
  return line([UP.clone().negate(),UP],axis,1,true);
}

export function beam(color: string) {
  const root = new T.Group();
  const mat = new T.MeshBasicMaterial({color,transparent:true,depthWrite:false});
  const stem = new T.Mesh(new T.CylinderGeometry(.009,.009,1,12),mat);
  const tip = new T.Mesh(new T.ConeGeometry(.038,.122,24),mat);
  stem.renderOrder=tip.renderOrder=5;
  root.add(stem,tip);
  return { root, dim(muted:boolean) { mat.opacity=muted?.22:1; }, point(v: Vec3) {
    const p = world(v);
    const len = p.length();
    const size = Math.min(1,len/.32);
    if (len > .0001) root.quaternion.setFromUnitVectors(UP,p.normalize());
    stem.scale.y = len-.111*size;
    stem.position.y = stem.scale.y/2;
    tip.scale.setScalar(size);
    tip.position.y = len-.061*size;
  } };
}

export function target(color:string) {
  const point = new T.Mesh(new T.SphereGeometry(.029,24,16),
    new T.MeshBasicMaterial({color,transparent:true,depthTest:false}));
  point.renderOrder=6;
  return point;
}
