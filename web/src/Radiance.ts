import * as T from "three";
import { CYAN, TAU, dial, glow, scaleMarks } from "./Optics";

function randomSeries() {
  let seed = 62732;
  return () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296;
}

// Static attributes seed a continuous stream. Motion, colour and point spread
// all happen in the vertex shader without uploading a new buffer every frame.
export function atmosphere(title: boolean) {
  const random = randomSeries();
  const count = title ? 5300 : 1100;
  const values = [];
  for (let i = 0; i < count; i++) {
    const a = random()*TAU;
    const x = random()*2-1;
    const r = Math.sqrt(1-x*x);
    const sphere = i < count*.38;
    const d = sphere ? .995 : 1.03+random()*1.65;
    values.push(r*Math.cos(a)*d, x*d, r*Math.sin(a)*d);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(values,3));
  const mat = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{ time:{value:0}, size:{value:1}, intensity:{value:title ? 1 : .63} },
    vertexShader:`
      uniform float time,size,intensity;
      varying float power;
      void main(){
        float u=fract(position.z*128.4+position.x*97.7);
        float pulse=.7+.3*sin(time*(u+1.)+u*38.);
        float brightness=pow(u,6.);
        power=pulse*intensity*(.15+.83*brightness);
        vec4 p=modelViewMatrix*vec4(position,1.);
        power*=1.-smoothstep(1.08,2.36,length(p.xy));
        gl_Position=projectionMatrix*p;
        gl_PointSize=(1.4+brightness*2.5)*size;
      }`,
    fragmentShader:`
      varying float power;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(.53,.82,1.,power*max(0.,1.-r*r));
      }`,
  });
  return new T.Points(geo,mat);
}

// A pair of warped particle sheets around the resonator. These are decorative
// menu previews only. The experiment view samples its own Hamiltonian instead.
function current() {
  const random = randomSeries();
  const values = [];
  const count = 59000;
  for (let i = 0; i < count; i++) {
    const theta = random()*TAU;
    const a = random()*TAU;
    const spread = Math.sqrt(-2*Math.log(.00001+random()));
    const f = random();
    const width = f < .55 ? .18 : f < .88 ? .85 : 2;
    values.push(theta, spread*Math.sin(a)*width, spread*Math.cos(a)*width);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(values,3));
  const mat = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{ time:{value:0}, size:{value:1}, style:{value:new T.Vector4()}, hue:{value:new T.Vector3()} },
    vertexShader:`
      uniform float time,size;
      uniform vec4 style;
      uniform vec3 hue;
      varying vec4 light;
      void main(){
        float seed=fract(position.x*50.+position.z*47.);
        float s=seed-.5;
        float t=time*.31;
        float a=position.x+t*(.7+.05*seed);
        float w=sin(2.*a+t*1.4);
        float h=sin(a*3.-t*2.5);
        float path=floor(seed*3.)-1.;
        float v=position.y;
        float phase=a+v*.056;
        float width=.042+.12*pow(abs(w),4.);
        float offset=.37*h+.22*w+v*width;
        offset+=style.y*(path*.47+.14*sin(path+4.*a+t));
        offset+=style.z*(s*sin(a+t)*1.6+.22*sin(5.*a-t));
        offset+=style.w*(sin(7.*a)*.16+sign(s)*.23);
        float r=1.018+position.z*(.028+.052*abs(h))-.18*style.w;
        r+=.05*sin(3.*a+t+v*.24);
        vec3 p=r*vec3(cos(phase)*cos(offset),sin(offset),sin(phase)*cos(offset));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float hot=pow(.5+.5*cos(2.*a-t*4.),12.);
        float flicker=pow(fract(131.*position.y),4.)*(.76+.24*sin(time*3.+s*44.));
        gl_PointSize=size*(1.1+2.45*flicker+.55*hot);
        vec3 tint=mix(vec3(.075,.61,1.),vec3(.24,1.,.96),.5+.5*h);
        tint=mix(tint,hue,smoothstep(-.37,.54,sin(a+.34))*style.x);
        if (style.y>.01) tint=mix(tint,path>0.?vec3(1.,.52,.16):vec3(.56,.27,1.),style.y*abs(path));
        float power=(.12+.57*flicker+.09*hot)*(.65+.35*smoothstep(-6.,-4.,eye.z));
        light=vec4(tint+flicker*.24,power);
      }`,
    fragmentShader:`
      varying vec4 light;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(light.rgb,light.w*max(0.,1.-r));
      }`,
  });
  const points = new T.Points(geo,mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  return points;
}

export function sculpture(texture: T.Texture) {
  const root = new T.Group();
  const gimbal = dial(true);
  gimbal.rotation.set(.24,-.12,.46);
  const outer = dial(true);
  outer.scale.setScalar(1.105);
  outer.rotation.set(-.36,.78,-1.07);
  const dialBack = scaleMarks(1.47,0xabe8ff,.31,300,.011);
  dialBack.rotation.x = Math.PI/2;
  dialBack.layers.set(1);
  const flux = current();
  const core = glow(texture,CYAN,1.5,.55);
  const flare = glow(texture,0xb7f9ff,.68,.93);
  const streak = glow(texture,CYAN,1,.59);
  streak.scale.set(1.92,.028,1);
  root.add(gimbal,outer,flux,core,flare,streak,dialBack);
  const sparks = [0x43daff,0xffad62,0x70fff5].map((color,i) => {
    const bulb = new T.Group();
    bulb.add(glow(texture,color,.87,.92),glow(texture,0xffffff,.25,1),glow(texture,color,1.74,.32));
    const line = glow(texture,color,.6,.91);
    line.scale.set(1,.025,1);
    bulb.add(line);
    if(i===1) bulb.children.forEach(item=>item.layers.set(1));
    (i===1 ? outer : gimbal).add(bulb);
    return bulb;
  });
  const style = new T.Vector4();
  const hue = new T.Vector3();
  function update(seconds: number, scale: number, mode: number, first = false) {
    // State transfer, unitary, robust, ensemble, echo, open, interference, control.
    style.set(...config[mode].shape);
    hue.set(...config[mode].color);
    const u=flux.material.uniforms;
    u.style.value.lerp(style, first ? 1 : .085);
    u.hue.value.lerp(hue, first ? 1 : .085);
    u.time.value=seconds;
    u.size.value=scale;
    const t=seconds*.09;
    flux.rotation.set(-.14+Math.sin(t)*.2, t, .39);
    outer.rotation.z += (-1.07 + .14*Math.sin(t*1.6)+style.z*.74-outer.rotation.z)*.08;
    gimbal.rotation.z += (.46 + .12*Math.sin(t)+style.w*.84-gimbal.rotation.z)*.08;
    dialBack.rotation.y = t*.13;
    sparks.forEach((spark,i) => {
      const angle = [.2,-.27,3.34][i]+t*(i===1 ? -1.6 : 1.2);
      spark.position.set(Math.cos(angle)*1.175,0,Math.sin(angle)*1.175);
    });
  }
  return {root,update};
}

const config: { shape:[number,number,number,number]; color:[number,number,number] }[] = [
  {shape:[.13,0,0,0], color:[.32,.58,1]},
  {shape:[0,1,0,0], color:[.84,.4,1]},
  {shape:[1,0,.45,0], color:[1,.41,.105]},
  {shape:[.77,0,1,0], color:[.64,.29,1]},
  {shape:[1,0,.62,.4], color:[.14,1,.7]},
  {shape:[.7,0,.17,.89], color:[.85,.64,1]},
  {shape:[1,0,0,1], color:[1,.28,.13]},
  {shape:[1,0,.8,.69], color:[.85,.22,.47]},
  {shape:[1,0,.25,0], color:[1,.55,.21]},
];
