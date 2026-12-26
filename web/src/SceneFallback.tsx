import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { GameProps, LabProps } from "./BlochScene";
import type { PairProps } from "./PairView";
import type { Playback, SceneModel } from "./Scene";
import { pairFrame } from "./pairs";
import { gateRotation, rotateBlochVector, type Vec3 } from "./quantum";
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
  const auto = menu || ("orbit" in model && model.orbit);

  useEffect(() => {
    setAngles(HOME);
    setZoom(1);
    setCursor(null);
  }, [reset]);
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
  const h = 147 / zoom, w = pair ? 304 : h;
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

const CYAN = "#53eaff", GOLD = "#ffc26d", VIOLET = "#ce9eff", RED = "#ff7988";
const COLORS = [CYAN, GOLD, VIOLET];
const AXES: Record<"X" | "Y" | "Z", Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const TAU = 2 * Math.PI;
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
  return { project, surface, point };
}
type Camera = ReturnType<typeof camera>;

function arc(count: number, at: (t: number) => Vec3) {
  return Array.from({ length: count + 1 }, (_, i) => at(i / count));
}

const meridians = Array.from({ length: 8 }, (_, i) => arc(72, (t) => {
  const longitude = i * Math.PI / 8;
  return [Math.cos(longitude) * Math.sin(TAU * t), Math.sin(longitude) * Math.sin(TAU * t), Math.cos(TAU * t)];
}));
function latitude(z: number) {
  const r = Math.sqrt(1 - z * z);
  return arc(72, (t) => [r * Math.cos(TAU * t), r * Math.sin(TAU * t), z]);
}
const mesh = [...meridians, ...[-.92, -.71, -.38, .38, .71, .92].map(latitude)];
const equator = latitude(0);
const labels: [Vec3, string][] = [
  [AXES.Z, "|0⟩"], [[0, 0, -1], "|1⟩"], [AXES.X, "+x"], [[-1, 0, 0], "−x"], [AXES.Y, "+y"], [[0, -1, 0], "−y"],
];

type SurfaceProps = { lens: Camera; labelsVisible: boolean; color: string; small?: boolean };
const Surface = memo(function Surface({ lens, labelsVisible, color, small }: SurfaceProps) {
  const id = useId();
  return (
    <g fill="none">
      <defs>
        <radialGradient id={id}>
          <stop stopColor={color} stopOpacity=".16" />
          <stop offset=".22" stopColor="#123652" stopOpacity=".22" />
          <stop offset=".8" stopColor="#0a1e36" stopOpacity=".75" />
          <stop offset=".965" stopColor="#19466a" stopOpacity=".65" />
          <stop offset="1" stopColor={color} stopOpacity=".63" />
        </radialGradient>
      </defs>
      <circle r={100} fill={`url(#${id})`} stroke={color} strokeOpacity=".68" strokeWidth=".65" />
      <path d={mesh.map((line) => "M" + line.map((v) => lens.point(v)).join("L")).join("")}
        stroke="#91c7ec" strokeWidth=".38" opacity=".32" />
      <path d={"M" + equator.map((v) => lens.point(v, 109)).join("L")} stroke={color} strokeWidth=".6" opacity=".7" />
      <path d={"M" + equator.map((v) => lens.point(v, 112)).join("L")} stroke="#a4ccdf" strokeWidth="3"
        strokeDasharray=".34 2.55" opacity=".65" />
      {labelsVisible && labels.map(([v, text]) => {
        const pos = lens.project(v, 126);
        return <g key={text}>
          <path d={"M0,0L" + lens.point(v, 115)} stroke="#c7dfee" strokeDasharray="2 2" strokeWidth=".75" opacity=".68" />
          <text x={pos.x} y={pos.y} fontSize={small ? 13 : 9}>{text}</text>
        </g>;
      })}
    </g>
  );
});

function Marker({ lens, vector, color = RED }: { lens: Camera; vector: Vec3; color?: string }) {
  const { x, y } = lens.project(vector);
  return (
    <g className="fallbackMarker" stroke={color} fill="none">
      <line x2={x} y2={y} strokeDasharray="3 2" strokeWidth=".8" />
      <circle cx={x} cy={y} r="9" strokeWidth=".7" />
      <circle cx={x} cy={y} r="5.5" strokeWidth="1.5" />
    </g>
  );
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
    <Surface lens={lens} color={CYAN} labelsVisible={!p.presentation} />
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
    <Surface lens={lens} labelsVisible={!p.cinematic} color={CYAN} />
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
        <path d="M103 68 A123 123 0 0 0 103 -68" opacity=".36" />
        <path d="M103 68 A123 123 0 0 0 103 -68" strokeWidth="3" pathLength="1" strokeDasharray={`${Math.max(0, amount)} 1`} />
      </g>;
    }) : <>
      {!p.cinematic && <Marker lens={lens} vector={p.target} />}
      {scan !== undefined && <Marker lens={lens} color={GOLD}
        vector={cloud ? frame.vectors[scan] : [Math.sin(phi), 0, Math.cos(phi)]} />}
    </>}
  </>;
}

function Link({ strength }: { strength: number }) {
  return <g opacity={strength} fill="none">
    {Array.from({ length: 13 }, (_, i) => {
      const y = Math.sin(i * .49) * strength * 49;
      return <path key={i} d={`M-156 0C-68 ${y} 68 ${-y} 156 0`} stroke={VIOLET} strokeWidth={1.2} opacity=".55" />;
    })}
  </g>;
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
    <Link strength={frame.concurrence} />
    {[frame.a, frame.b].map((v, i) => {
      const axis = p.measurementAxes?.[i] ?? AXES[p.bases[i]];
      const pos = lens.project(axis);
      return <g key={i} transform={`translate(${i ? 156 : -156},0)`}>
        <text y="-139" fontSize={15} style={{ fill: COLORS[i] }}>{i ? "B" : "A"}</text>
        <Surface lens={lens} labelsVisible small color={COLORS[i]} />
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
  const paired = mode === 8;
  const colors = ["#63daff", VIOLET, GOLD, "#c292ff", "#53f3d2", "#d8adff", "#ff9073", "#ff6d99"];
  return <g>
    {paired && <g transform="scale(.47) rotate(-18)"><Link strength={1} /></g>}
    {(paired ? [CYAN, GOLD] : [colors[mode] ?? CYAN]).map((color, i) => (
      <g key={i} transform={paired ? `translate(${i ? 70 : -70} ${i ? -23 : 23}) scale(.52)` : undefined}>
        <Surface lens={lens} color={color} labelsVisible={false} />
        {[-1, 1].map((sign) => {
          const orbit = arc(160, (t) => {
            const a = TAU * t;
            const b = sign * (.4 + .75 * Math.sin(mode + .5)) + .2 * Math.sin(a * (mode % 4 + 2));
            return [1.16 * Math.cos(a), 1.16 * Math.sin(a) * Math.cos(b), 1.16 * Math.sin(a) * Math.sin(b)];
          });
          const tip = lens.project(orbit[sign < 0 ? 98 : 19]);
          return <g key={sign}>
            <Trail lens={lens} vectors={orbit} color={sign < 0 ? CYAN : color} />
            <circle cx={tip.x} cy={tip.y} r={8} fill={color} opacity=".22" />
            <circle cx={tip.x} cy={tip.y} r={2.5} fill="white" />
          </g>;
        })}
        <circle r={18} fill={color} opacity=".14" />
        <circle r={4} fill={color} />
        <path d="M-64,0 H64" stroke={color} strokeWidth=".6" />
      </g>
    ))}
  </g>;
}
