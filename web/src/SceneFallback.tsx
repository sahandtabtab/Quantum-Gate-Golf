import { memo, useEffect, useContext, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { GameProps, LabProps } from "./BlochScene";
import type { PairProps } from "./PairView";
import type { Playback, SceneModel } from "./Scene";
import { pairFrame } from "./pairs";
import { gateRotation, rotateBlochVector, type Vec3 } from "./quantum";
import { Tex } from "./Tex";
import { FullDetail } from "./Tools";
import { examples, polar } from "./coordinates";
import "./fallback.css";

export default function SceneFallback({ model, clock }: { model: SceneModel; clock: Playback }) {
  const [angles, setAngles] = useState(HOME);
  const [zoom, setZoom] = useState(1);
  const [cursor, setCursor] = useState<Vec3 | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean; start: typeof HOME } | null>(null);
  const touched = useRef(false);
  const lens = useMemo(() => camera(angles), [angles]);
  const picking = "picking" in model && model.picking;
  const pair = "bases" in model;
  const menu = "preview" in model;
  const reset = "resetView" in model ? model.resetView : 0;
  const auto = ("orbit" in model && model.orbit);

  useEffect(() => {
    setAngles(menu ? {yaw:.604,tilt:.398} : HOME);
    setZoom(1);
    setCursor(null);
  }, [reset,menu]);
  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let last = 0;
    let id = requestAnimationFrame(step);
    function step(now: number) {
      if (!touched.current && now - last >= 45) {
        const elapsed = Math.min(now - last, 90);
        setAngles((a) => ({ ...a, yaw: a.yaw + elapsed * .00016 }));
        last = now;
      }
      id = requestAnimationFrame(step);
    }
    return () => cancelAnimationFrame(id);
  }, [auto]);
  useEffect(() => {
    if (menu || pair) return;
    const node = svg.current!;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey) return;
      e.preventDefault();
      setZoom((value) => Math.min(1.65, Math.max(.7, value * (e.deltaY < 0 ? 1.07 : 1 / 1.07))));
    }
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [menu, pair]);

  function point(e: PointerEvent<SVGSVGElement>) {
    const transform = e.currentTarget.getScreenCTM();
    if (!transform) return null;
    const position = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform.inverse());
    return lens.surface(position.x / 100, position.y / 100);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const gesture = drag.current;
    if (gesture?.id !== e.pointerId) {
      if (picking && !gesture) setCursor(point(e));
      return;
    }
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if (Math.hypot(dx, dy) > 5) gesture.moved = true;
    if (!gesture.moved) return;
    const size = Math.min(e.currentTarget.clientWidth, e.currentTarget.clientHeight);
    setAngles({
      yaw: gesture.start.yaw - 4 * dx / size,
      tilt: Math.max(-1.52, Math.min(1.52, gesture.start.tilt + 4 * dy / size)),
    });
    if (picking) setCursor(null);
  }
  const h = (menu ? 133 : 147) / zoom, w = pair ? 304 : h;
  return <div className={"sceneMount fallbackMount" + (picking ? " selecting" : "")} data-testid={pair ? "pair-scene" : "bloch-scene"}>
    <svg ref={svg} viewBox={`${-w} ${-h} ${2 * w} ${2 * h}`} role="img"
      aria-label={pair ? "Two qubits. Drag to orbit both spheres." : "Bloch sphere. Drag to orbit."}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        touched.current = true;
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, start: angles };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move} onPointerLeave={() => setCursor(null)}
      onPointerUp={(e) => {
        const gesture = drag.current;
        if (gesture?.id !== e.pointerId) return;
        drag.current = null;
        if (picking && "onPick" in model && !gesture.moved && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) <= 5) {
          const v = point(e);
          if (v) model.onPick?.(v);
        }
        setCursor(null);
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      {"bases" in model ? <Pair p={model} lens={lens} /> :
        "run" in model ? <Lab p={model} lens={lens} /> :
        "gateSequence" in model ? <Game p={model} lens={lens} clock={clock} /> :
        <Preview lens={lens} mode={model.preview} />}
      {picking && cursor && <Marker lens={lens} vector={cursor} color={GOLD} />}
    </svg>
  </div>;
}

const CYAN = "#72d6f5", GOLD = "#ffb680", VIOLET = "#d3a9fc", GOAL = "#ffda62";
const COLORS = [CYAN, GOLD, VIOLET];
const AXES: Record<"X" | "Y" | "Z", Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const HOME = { yaw: -.92, tilt: .4 };

// Orthographic projection in the same positive-z-up Bloch frame as the game.
function camera({ yaw, tilt }: typeof HOME) {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(tilt), b = Math.sin(tilt);
  const project = ([x, y, z]: Vec3, scale = 100) => ({
    x: (c * y - s * x) * scale,
    y: (b * (c * x + s * y) - a * z) * scale,
  });
  function surface(x: number, y: number): Vec3 | null {
    const r = 1 - x * x - y * y;
    if (r < 0) return null;
    const depth = Math.sqrt(r);
    return [-s * x + c * (b * y + a * depth), c * x + s * (b * y + a * depth), b * depth - a * y];
  }
  function point(v: Vec3, scale = 100) {
    const { x, y } = project(v, scale);
    return x.toFixed(2) + "," + y.toFixed(2);
  }
  const depth = ([x,y,z]:Vec3)=>a*(c*x+s*y)+b*z;
  return { project, surface, point, depth };
}
type Camera = ReturnType<typeof camera>;

function arc(count: number, at: (t: number) => Vec3) {
  return Array.from({ length: count + 1 }, (_, i) => at(i / count));
}

const labels: [Vec3, string][] = [
  [AXES.Z, "|0⟩"], [[0,0,-1], "|1⟩"], [AXES.X, "x"], [AXES.Y, "y"],
];

function Tag({x,y,text,size=10,color="#f6f4e9"}:{x:number;y:number;text:string;size?:number;color?:string}) {
  return <foreignObject x={x-17} y={y-13} width="34" height="26" pointerEvents="none" aria-hidden="true">
    <div style={{display:"grid",height:"100%",placeItems:"center",fontSize:size,color}}><Tex>{text}</Tex></div>
  </foreignObject>;
}

type SurfaceProps = { lens: Camera; labelsVisible: boolean; small?: boolean };
const Surface = memo(function Surface({ lens, labelsVisible, small }: SurfaceProps) {
  const full=useContext(FullDetail);
  return (
    <g fill="none" stroke="#f6f4e9">
      <circle r={100} fill="#ffffff" fillOpacity=".03" strokeOpacity=".92" strokeWidth=".65" />
      {labelsVisible && <>
        {(full ? [0,1,2] : [0]).map(i=>{
          const at=(t:number):Vec3=>i===0 ? [Math.cos(t),Math.sin(t),0] :
            i===1 ? [Math.cos(t),0,Math.sin(t)] : [0,Math.cos(t),Math.sin(t)];
          const start=Math.atan2(lens.depth(at(Math.PI/2)),lens.depth(at(0)))-Math.PI/2;
          return [0,1].map(back=><polyline key={i+"-"+back}
            points={arc(90,t=>at(start+Math.PI*(t+back))).map(v=>lens.point(v)).join(" ")}
            strokeWidth=".65" opacity={(back?.51:.8)*(i?.4:1)} strokeDasharray={back?"3 3":undefined} />);
        })}
        {labels.map(([v, text]) => {
          const end=lens.project(v,111);
          const r=Math.hypot(end.x,end.y);
          if(r<20) return null;
          const pos=lens.project(v, r>80 && r<100 ? 111*112/r : 124);
          return <g key={text}>
            <path d={"M0,0L" + lens.point(v, text==="|1⟩"?100:110)} strokeDasharray={text==="|1⟩"?"3 3":undefined} strokeWidth=".62" opacity=".8" />
            {text!=="|1⟩" && <path transform={`translate(${end.x} ${end.y}) rotate(${Math.atan2(end.y,end.x)*180/Math.PI})`} d="M0 0L-6 -1.6V1.6Z" fill="#f6f4e9" stroke="none" />}
            <Tag {...pos} text={text} size={small?13:10}/>
          </g>;
        })}
      </>}
    </g>
  );
});

function Marker({ lens, vector, color = GOAL }: { lens: Camera; vector: Vec3; color?: string }) {
  const { x, y } = lens.project(vector);
  return <circle className="fallbackMarker" cx={x} cy={y} r="3" fill={color} />;
}

function Arrow({ lens, v, color }: { lens: Camera; v: Vec3; color: string }) {
  const { x, y } = lens.project(v);
  const angle = Math.atan2(y, x) * 180 / Math.PI;
  return (
    <g fill={color} className="fallbackArrow">
      <line x2={x} y2={y} stroke={color} strokeWidth="2" />
      {Math.hypot(x, y) > 10 && <path transform={`translate(${x} ${y}) rotate(${angle})`} d="M0 0L-10 -3.5L-10 3.5Z" />}
      <circle cx={x} cy={y} r={2.2} stroke={color} fill="#ffffff" />
    </g>
  );
}

function Trail({ lens, vectors, color, ghost = false }: { lens: Camera; vectors: Vec3[]; color: string; ghost?: boolean }) {
  if (vectors.length < 2) return null;
  return <polyline className="fallbackTrail" fill="none" stroke={color} strokeWidth={ghost ? .9 : 1.45}
    strokeLinejoin="round" strokeDasharray={ghost ? "3 2" : undefined} opacity={ghost ? .62 : .88}
    points={vectors.map((v) => lens.point(v)).join(" ")} />;
}

function gatePath(states: Vec3[], gates: string[], error: number, turns: number) {
  const path = [states[0]];
  for (let i = 0; i < turns && i < gates.length; i++) {
    const { axis, angle } = gateRotation(gates[i]);
    const rotation = { axis, angle: angle * (1 + error) };
    const fraction = Math.min(1, turns - i);
    const steps = Math.min(720, Math.max(1, Math.ceil(Math.abs(rotation.angle * fraction) * 16)));
    for (let j = 1; j <= steps; j++) path.push(rotateBlochVector(states[i], rotation, fraction * j / steps));
    if (fraction === 1) path[path.length - 1] = states[i + 1];
  }
  return path;
}

function Game({ p, lens, clock }: { p: GameProps; lens: Camera; clock: Playback }) {
  const live = useRef(p);
  const [turns, setTurns] = useState(clock.turns);
  useLayoutEffect(() => { live.current = p; });
  useLayoutEffect(() => {
    clock.sync(p);
    setTurns(clock.turns);
    if (!clock.running || p.reviewStep !== null) return;
    let id = requestAnimationFrame(tick);
    function tick(now: number) {
      setTurns(clock.tick(live.current, now));
      if (clock.running) id = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(id);
  }, [clock, p.replayNonce, p.reviewStep]);

  const t = p.reviewStep ?? turns;
  const visible = (i: number) => p.focusedProbe === undefined || p.focusedProbe === i;
  return <>
    <Surface lens={lens} labelsVisible={!p.presentation} />
    {p.ghostVectors?.map((states, i) => {
      if (!visible(i)) return null;
      const gates = p.ghostSequence ?? [];
      return <Trail key={i} lens={lens} color={COLORS[i]} vectors={gatePath(states, gates, p.gateErrorEpsilon, gates.length)} ghost />;
    })}
    {(p.probeKeyVectors ?? [p.keyVectors]).map((states, i) => {
      const path = gatePath(states, p.gateSequence, p.gateErrorEpsilon, t);
      return <g key={i} opacity={visible(i) ? 1 : .25}>
        {visible(i) && <Trail lens={lens} vectors={path} color={COLORS[i]} />}
        <Arrow lens={lens} v={path[path.length - 1]} color={COLORS[i]} />
      </g>;
    })}
    {p.targetVector && <Marker lens={lens} vector={p.targetVector} />}
  </>;
}

function slice(path: Vec3[], time: number, tip: Vec3) {
  return [...path.slice(0, Math.ceil(time * (path.length - 1))), tip];
}

function Lab({ p, lens }: { p: LabProps; lens: Camera }) {
  const { run, mode, progress, scan } = p;
  const frame = run.at(progress);
  const path = useMemo(() => run.duration ? arc(160, (t) => run.at(t).mean) : [], [run]);
  const phi = ((scan ?? 180) - 180) * Math.PI / 180;
  const cloud = frame.vectors.length > 1;
  const bright = (1 + frame.overlap.re * Math.cos(phi) + frame.overlap.im * Math.sin(phi)) / 2;
  return <>
    <Surface lens={lens} labelsVisible />
    {cloud && [GOLD, VIOLET].map((color, half) => {
      const mid = Math.floor(frame.vectors.length / 2);
      const group = frame.vectors.slice(half * mid, (half + 1) * mid + 1);
      return <g key={color} stroke={color} fill="none">
        <path d={group.filter((_, i) => i % 10 === 0).map((v) => "M0,0L" + lens.point(v)).join("")} strokeWidth=".6" opacity=".55" />
        <polyline points={group.map((v) => lens.point(v)).join(" ")} strokeWidth="2" />
      </g>;
    })}
    <Trail lens={lens} color={CYAN} vectors={slice(path, progress, frame.mean)} />
    <Arrow lens={lens} v={frame.mean} color={CYAN} />
    {mode === "interference" ? [-1, 1].map((sign) => {
      const color = sign < 0 ? GOLD : CYAN;
      const amount = sign < 0 ? 1 - bright : bright;
      return <g key={sign} stroke={color} fill="none" transform={`scale(${sign},1)`}>
        <path d="M117 50V-50" opacity=".36" />
        <path d="M117 50V-50" strokeWidth="3" pathLength="1" strokeDasharray={`${Math.max(0, amount)} 1`} />
      </g>;
    }) : <>
      {!p.cinematic && <Marker lens={lens} vector={p.target} />}
      {scan !== undefined && <Marker lens={lens} color={GOLD}
        vector={cloud ? frame.vectors[scan] : [Math.sin(phi), 0, Math.cos(phi)]} />}
    </>}
  </>;
}

function Pair({ p, lens }: { p: PairProps; lens: Camera }) {
  const { run, progress } = p;
  const path = useMemo(() => {
    const samples = run.duration ? Array.from({ length: 161 }, (_, i) => run.at(i / 160)) : [];
    return [samples.map((f) => f.a), samples.map((f) => f.b)];
  }, [run]);
  const goal = p.target && pairFrame(p.target);
  const frame = run.at(progress);
  return <>
    {[frame.a, frame.b].map((v, i) => {
      const axis = p.measurementAxes?.[i] ?? AXES[p.bases[i]];
      const pos = lens.project(axis);
      return <g key={i} transform={`translate(${i ? 156 : -156},0)`}>
        <text y="-139" fontSize={15} style={{ fill: COLORS[i] }}>{i ? "B" : "A"}</text>
        <Surface lens={lens} labelsVisible small />
        <line className="fallbackDetector" x1={-pos.x} y1={-pos.y} x2={pos.x} y2={pos.y} stroke={COLORS[i]} strokeDasharray="4 2" strokeWidth={p.measurementAxes ? 2 : 1} />
        <circle cx={pos.x} cy={pos.y} r="5" stroke={COLORS[i]} fill={p.measurementAxes ? COLORS[i] : "none"} />
        <Trail lens={lens} vectors={slice(path[i], progress, v)} color={COLORS[i]} />
        <Arrow lens={lens} v={v} color={COLORS[i]} />
        {goal && <Marker lens={lens} vector={i ? goal.b : goal.a} />}
      </g>;
    })}
  </>;
}

function Preview({ lens, mode }: { lens: Camera; mode: number }) {
  const [theta,phi]=(examples[mode]??examples[0]).map(a=>a*Math.PI/180);
  const state=polar(theta,phi);
  const projection:Vec3=[state[0],state[1],0];
  const path=(fn:(t:number)=>Vec3,scale:number)=>arc(50,fn).map(v=>lens.point(v,scale)).join(" ");
  return <g>
    <Surface lens={lens} labelsVisible />
    <polyline points={"0,0 "+lens.point(projection)+" "+lens.point(state)} fill="none" stroke="#f6f4e9" strokeDasharray="3 3" strokeWidth=".6" />
    <polyline points={path(t=>polar(theta*t,phi),31)} stroke={GOAL} fill="none" />
    <polyline points={path(t=>polar(Math.PI/2,phi*t),46)} stroke="#79e3b0" fill="none" />
    <Tag {...lens.project(polar(theta/2,phi),41)} text="θ" color={GOAL} />
    <Tag {...lens.project(polar(Math.PI/2,phi/2),69)} text="φ" color="#79e3b0" />
    <Tag {...lens.project(state,119)} text="|ψ⟩" color={CYAN} />
    <Arrow lens={lens} v={state} color={CYAN}/>
  </g>;
}
