import * as T from "three";
import type { Vec3 } from "./quantum";

export const TAU = Math.PI * 2;
export const UP = new T.Vector3(0, 1, 0);
export const CYAN = 0x53eaff;
export const COLORS = [CYAN, 0xffc26d, 0xce9eff];
export const world = ([x, y, z]: Vec3) => new T.Vector3(x, z, -y);
const white = 0xeeffff;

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

export function line(points: T.Vector3[], color: number, opacity: number, dashed = false) {
  const geometry = new T.BufferGeometry().setFromPoints(points);
  const options = { color, opacity, transparent: true, depthWrite: false, blending: T.AdditiveBlending };
  const material = dashed ? new T.LineDashedMaterial({ ...options, dashSize: .035, gapSize: .028 }) : new T.LineBasicMaterial(options);
  const path = new T.Line(geometry, material);
  if (dashed) path.computeLineDistances();
  return path;
}

function circle(radius: number, color: number, alpha: number, start = 0, length = TAU) {
  const n = Math.ceil(210 * length / TAU);
  return line(Array.from({ length: n + 1 }, (_, i) => {
    const a = start + i / n * length;
    return new T.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius);
  }), color, alpha);
}

export function scaleMarks(r: number, color: number, opacity: number, count: number, size: number) {
  const pts: T.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const a = i / count * TAU;
    const p = new T.Vector3(Math.sin(a), 0, Math.cos(a));
    const len = i % 10 === 0 ? 3 : i % 5 === 0 ? 1.9 : 1;
    pts.push(p.clone().multiplyScalar(r), p.multiplyScalar(r + size * len));
  }
  return new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),
    new T.LineBasicMaterial({ color, depthWrite: false, transparent: true, opacity }));
}

export function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(128,128,0,128,128,128);
  for (const [r, a] of [[0,1],[.035,.95],[.1,.51],[.2,.25],[.4,.095],[.7,.022],[1,0]]) {
    g.addColorStop(r, "rgba(255,255,255," + a + ")");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0,0,256,256);
  return new T.CanvasTexture(canvas);
}

export function glow(map: T.Texture, color: number, size: number, opacity = 1) {
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, color, transparent: true, opacity,
    blending: T.AdditiveBlending, depthWrite: false, depthTest: false }));
  sprite.scale.setScalar(size);
  sprite.renderOrder = 6;
  return sprite;
}

// The glass is shaded in view space. Narrow strip lights stay fixed in the studio
// while the grid and the interior rotate with the camera.
export function crystal(title: boolean) {
  const group = new T.Group();
  const glass = new T.Mesh(new T.SphereGeometry(1, 128, 80), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { intensity: { value: title ? 1 : .76 } },
    vertexShader: `
      varying vec3 v;
      void main() {
        v = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 v;
      uniform float intensity;
      float strip(vec3 n, vec3 light, float k) {
        return exp(-k*length(cross(n,normalize(light))));
      }
      void main() {
        vec3 n=normalize(v);
        float d=max(n.z,0.);
        float rim=pow(1.-d,2.7);
        float caustic=exp(-abs(d-.18)*55.)+.24*exp(-abs(d-.34)*80.);
        float side=pow(abs(n.x*.77-n.y*.638),5.);
        float blue=pow(abs(n.x*.46+n.y*.888),4.);
        float glint=strip(n,vec3(-.84,.55,.18),7.)+strip(n,vec3(.45,-.88,.14),6.);
        float top=exp(-abs(d-.45)*12.)*pow(max(0.,n.y*.78-n.x*.62),7.);
        vec3 c=vec3(.022,.073,.12)+vec3(.028,.10,.16)*(1.-d);
        c+=vec3(.11,.46,.74)*(rim*1.18+blue*.34+caustic*.28);
        c+=vec3(.44,.82,1.)*(side*rim*1.7+top*.92+glint*.92+caustic*side*.84);
        c+=vec3(.71,.94,1.)*pow(1.-d,14.)*1.9;
        gl_FragColor=vec4(c, intensity*min(.96,.27+rim*.8+side*.24+glint*.54+caustic*.24));
      }`,
  }));
  glass.renderOrder = 1;
  group.add(glass);
  const tint = 0x78ccf3;
  const opacity = title ? .116 : .24;
  for (let i = 0; i < 8; i++) {
    const meridian = circle(1, tint, opacity);
    meridian.rotation.set(Math.PI / 2, Math.PI * i / 8, 0, "YXZ");
    if (i % 2) meridian.layers.set(1);
    group.add(meridian);
  }
  for (let i = -5; i <= 5; i++) {
    const lat = Math.PI * i / 12;
    const parallel = circle(Math.cos(lat), tint, i ? opacity : .56);
    parallel.position.y = Math.sin(lat);
    if (i % 2) parallel.layers.set(1);
    group.add(parallel);
  }
  return group;
}

// Brushed metal, bevels, and etched scales use a common ring plane (XZ).
function metal(r: number, width: number, depth: number, opening: number) {
  const shape = new T.Shape();
  const h = depth * .5;
  const b = Math.min(h, width / 2) * .55;
  shape.moveTo(r,-h+b);
  shape.lineTo(r+b,-h);
  shape.lineTo(r+width-b,-h);
  shape.lineTo(r+width,-h+b);
  shape.lineTo(r+width,h-b);
  shape.lineTo(r+width-b,h);
  shape.lineTo(r+b,h);
  shape.lineTo(r,h-b);
  shape.closePath();
  const geo = new T.LatheGeometry(shape.getPoints(), 220, opening, TAU-opening*2);
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 viewPoint;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        viewPoint=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 viewPoint;
      void main(){
        vec3 n=normalize(cross(dFdx(viewPoint),dFdy(viewPoint)));
        vec3 p=normalize(vec3(viewPoint.xy,.2));
        float a=dot(p,vec3(.78,-.6,.08))+.13*n.x;
        float shine=pow(abs(a),8.)+.56*pow(abs(p.x*.36+p.y*.93),18.);
        float hard=exp(-40.*abs(a-.56))+exp(-95.*abs(a+.85));
        float light=.045+shine*(.15+.8*n.z)+hard*.7+abs(n.y)*.094;
        gl_FragColor=vec4(light*vec3(.75,.91,1.)+vec3(.004,.015,.035),1.);
      }`,
  });
  return new T.Mesh(geo, mat);
}

export function dial(title: boolean, active = false) {
  const group = new T.Group();
  const r = active ? 1.066 : title ? 1.17 : 1.098;
  const hue = active ? 0xffc377 : 0x8be3ff;
  group.add(circle(r, hue, active ? .91 : .4));
  if (!active) {
    const rim = metal(r+.012, title ? .042 : .019, title ? .027 : .015, .12);
    const extra = circle(r+(title ? .072 : .047),0xb0e2ff,.32);
    extra.layers.set(1);
    if(!title) rim.layers.set(1);
    group.add(rim,extra);
  }
  const ticks = scaleMarks(r-.009, hue, active ? .92 : .65, title ? 360 : 144, title ? -.023 : -.014);
  if(!active) ticks.layers.set(1);
  group.add(ticks);
  for (let i = 0; i < 4; i++) {
    const start = i*TAU/4;
    const light = circle(r+.004, hue, .97, start-.084, .168);
    const v = new T.Vector3(Math.cos(start),0,Math.sin(start));
    const index = new T.Mesh(new T.BoxGeometry(.016,.015,.053), new T.MeshBasicMaterial({ color: hue }));
    index.position.copy(v).multiplyScalar(r-.017);
    index.rotation.y = Math.PI/2 - start;
    group.add(index, light);
  }
  if (active) {
    group.add(line([UP.clone().multiplyScalar(-1.27), UP.clone().multiplyScalar(1.27)], hue,.96,true));
    const pole = new T.Mesh(new T.OctahedronGeometry(.03), new T.MeshBasicMaterial({ color: hue }));
    pole.position.y = 1.27;
    group.add(pole);
  }
  return group;
}

export function labels() {
  const group = new T.Group();
  const axes: Vec3[] = [[1,0,0],[0,1,0],[0,0,1]];
  const names = ["x","y","z"];
  for (const [i, axis] of axes.entries()) {
    const end = world(axis).multiplyScalar(1.2);
    group.add(line([end.clone().negate(), end], 0x9fdefc,.58, true));
    for (const sign of [-1,1]) {
      const canvas = document.createElement("canvas");
      canvas.width = 200;
      canvas.height = 100;
      const ctx = canvas.getContext("2d")!;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "600 62px Arial, sans-serif";
      const text = i === 2 ? sign > 0 ? "|0⟩" : "|1⟩" : (sign > 0 ? "+" : "−") + names[i];
      ctx.strokeStyle = "#04111c";
      ctx.lineWidth = 10;
      ctx.strokeText(text, 100, 50);
      ctx.fillStyle = "#caf0ff";
      ctx.fillText(text, 100, 50);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      const tag = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, depthTest: false }));
      tag.position.copy(end).multiplyScalar(sign*1.085);
      tag.renderOrder = 9;
      group.add(tag);
    }
  }
  return group;
}

export function beam(color: number, texture: T.Texture) {
  const root = new T.Group();
  const mat = new T.MeshBasicMaterial({ color });
  const stem = new T.Mesh(new T.CylinderGeometry(.011,.008,1,12),mat);
  const tip = new T.Mesh(new T.ConeGeometry(.047,.154,24),mat);
  const spark = new T.Mesh(new T.SphereGeometry(.022,16,10),new T.MeshBasicMaterial({color:white}));
  const aura = glow(texture, color, .44);
  root.add(stem,tip,spark,aura);
  function dim(muted: boolean) {
    if (mat.transparent === muted) return;
    for (const material of [mat, spark.material]) {
      material.transparent = muted;
      material.depthWrite = !muted;
      material.opacity = muted ? .25 : 1;
      material.needsUpdate = true;
    }
    aura.visible = !muted;
  }
  return { root, dim, point(v: Vec3) {
    const p = world(v);
    const len = p.length();
    const size = Math.min(1,len/.32);
    if (len > .0001) root.quaternion.setFromUnitVectors(UP,p.normalize());
    stem.scale.y = len-.13*size;
    stem.position.y = stem.scale.y/2;
    tip.scale.setScalar(size);
    tip.position.y = len-.077*size;
    spark.position.y = aura.position.y = len;
  } };
}

export function target(texture: T.Texture) {
  const group = new T.Group();
  const color = 0xff6471;
  for (const [r,w] of [[.093,.008],[.126,.002],[.035,.004]]) {
    const ring = new T.Mesh(new T.TorusGeometry(r,w,8,60), new T.MeshBasicMaterial({ color, transparent:true, depthTest:false }));
    ring.renderOrder = 7;
    group.add(ring);
  }
  group.add(glow(texture, color,.6,.8));
  return group;
}
