import { memo, useEffect, useRef, type PointerEvent } from "react";
import { axes, clamp } from "./pulse";
import type { Vec3 } from "./quantum";
import { extent, factor, type Wave } from "./pulseDraft";
import { connect, type StrokePoint } from "./stroke";
import { Tex } from "./Tex";

export const pens = ["Freehand", "Line", "Rectangle", "Erase"] as const;
export type Pen = typeof pens[number];
type Gesture = {
  id: number; base: Wave; fields: Vec3[]; k: number;
  first: StrokePoint; last: StrokePoint; scale: number;
  u: number; raf: number; host: HTMLElement;
};
type Props = {
  wave: Wave; pin?: Wave; u: number; pen: Pen; snap: boolean; visible: boolean[];
  selected: number; locked: boolean;
  draw: (wave: Wave, u: number, k: number, done: boolean) => void;
  cancel: () => void;
  seek: (u: number, k: number) => void;
  adjust: (k: number, index: number, value: number) => void;
};

export const compact = (v: number) => {
  const value = Number(v.toPrecision(5)).toString();
  return value.length <= 7 ? value : v.toExponential(1).replace("e+", "e");
};
export function pulseTime(seconds: number, duration: number) {
  if (duration < .001) return compact(seconds * 1e6) + " µs";
  if (duration < 1) return compact(seconds * 1e3) + " ms";
  return compact(seconds) + " s";
}
export const channel = (k: number) => "xyz"[k];
export function B({ k }: { k: number }) {
  return <Tex>{"b_" + channel(k) + "(t)"}</Tex>;
}

// Step edges are exact, including low sample counts imported from the lab.
const Steps = memo(function Steps({ fields, k, scale, ghost = false }:
  { fields: Vec3[]; k: number; scale: number; ghost?: boolean }) {
  let d = "M0 0";
  for (let i=0; i<fields.length; i++) d += "V" + (-fields[i][k] / scale * 48).toFixed(3) + "H" + (i+1);
  return <svg viewBox={"0 -50 " + fields.length + " 100"} preserveAspectRatio="none" aria-hidden="true">
    {!ghost && <path d={d + "V0Z"} fill="currentColor" opacity=".13" />}
    <path d={d} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke"
      strokeDasharray={ghost ? "5 4" : undefined} opacity={ghost ? .68 : 1} strokeWidth={ghost ? 1.25 : 1.65} />
  </svg>;
});

export default function WaveEditor({ wave, pin, u, pen, snap, visible, selected, locked, draw, cancel, seek, adjust }: Props) {
  const drag = useRef<Gesture | null>(null);
  const range = extent(wave, pin);
  const n = wave.fields.length, index = Math.min(n-1,Math.floor(u*n));
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;

  useEffect(() => {
    function abort() {
      const g = drag.current;
      if (!g) return;
      drag.current = null;
      cancelAnimationFrame(g.raf);
      if (g.host.hasPointerCapture(g.id)) g.host.releasePointerCapture(g.id);
      cancelRef.current();
    }
    function key(e: KeyboardEvent) { if (e.key === "Escape") abort(); }
    window.addEventListener("keydown",key);
    window.addEventListener("blur",abort);
    return () => {
      window.removeEventListener("keydown",key);
      window.removeEventListener("blur",abort);
      abort();
    };
  }, []);

  function paint(e: PointerEvent<HTMLDivElement>, k: number) {
    if (locked || !e.isPrimary || !visible[k]) return;
    const first = e.type === "pointerdown", done = e.type === "pointerup";
    if (first && (e.button !== 0 || drag.current)) return;
    if (!first && drag.current?.id !== e.pointerId) return;
    const host = e.currentTarget, box = host.getBoundingClientRect();
    const scale = drag.current?.scale ?? range * factor(wave,k);
    const quantize = (v: number) => snap ? Math.round(v / scale * 16) / 16 * scale : v;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const event of events.length && !done ? events : [e.nativeEvent]) {
      const u = clamp((event.clientX-box.left) / box.width);
      const value = pen === "Erase" ? 0 : quantize(clamp((.5-(event.clientY-box.top)/box.height)/.48,-1,1)*scale);
      const point = {index: Math.min(n-1,Math.floor(u*n)), value};
      if (!drag.current) {
        host.setPointerCapture(e.pointerId);
        drag.current = {id:e.pointerId, base:wave, fields:wave.fields.slice(), k, first:point,
          last:point, scale, u, raf:0, host};
      }
      const g = drag.current;
      const fixed = pen === "Line" || pen === "Rectangle";
      if (fixed) g.fields = g.base.fields.slice();
      const set = (i: number, y: number) => {
        const v: Vec3 = [...g.fields[i]];
        v[k] = pen === "Rectangle" ? value : quantize(y);
        g.fields[i] = v;
      };
      if (fixed) set(g.first.index,g.first.value);
      connect(fixed ? g.first : g.last, point, set);
      g.last = point;
      g.u = u;
    }
    const g = drag.current!;
    const emit = (complete: boolean) => draw({...g.base,fields:g.fields.slice()}, g.u, k, complete);
    if (done) {
      cancelAnimationFrame(g.raf);
      drag.current = null;
      emit(true);
    } else if (!g.raf) {
      g.raf = requestAnimationFrame(() => {
        g.raf = 0;
        if (drag.current === g) emit(false);
      });
    }
  }
  function lost(id: number) {
    if (drag.current?.id !== id) return;
    cancelAnimationFrame(drag.current.raf);
    drag.current = null;
    cancel();
  }
  return <div className="waveRows">
    {axes.map(k => {
      const value = wave.fields[index][k] / factor(wave,k);
      const scale = range * factor(wave,k);
      return <div className="waveRow" key={k} data-axis={k} data-muted={!wave.enabled[k]}>
        <button className="waveName" title="Select channel" aria-pressed={selected===k}
          aria-label={"Select " + channel(k) + " channel"} onClick={()=>seek(u,k)}><B k={k}/></button>
        <div className="waveTrack" role="slider" tabIndex={locked || !visible[k] ? -1 : 0}
          aria-disabled={locked || !visible[k]} aria-label={"Draw " + channel(k) + " field"}
          aria-valuemin={-range} aria-valuemax={range} aria-valuenow={value}
          aria-valuetext={"Sample " + (index+1) + ", " + compact(value) + (wave.normalized ? "" : " rad/s")}
          onPointerDown={e=>paint(e,k)} onPointerMove={e=>paint(e,k)} onPointerUp={e=>paint(e,k)}
          onPointerCancel={e=>lost(e.pointerId)} onLostPointerCapture={e=>lost(e.pointerId)}
          onKeyDown={e=>{
            if (locked || !visible[k]) return;
            const step = snap ? range/16 : range/(e.shiftKey ? 10 : 100);
            if (["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) {
              const i = e.key === "Home" ? 0 : e.key === "End" ? n-1 : clamp(index+(e.key==="ArrowRight"?1:-1),0,n-1);
              seek((i+.5)/n,k);
            } else if (["ArrowDown","ArrowUp","Delete"].includes(e.key)) {
              adjust(k,index,e.key==="Delete"?0:clamp(value+(e.key==="ArrowUp"?step:-step),-range,range)*factor(wave,k));
            } else return;
            e.preventDefault();
          }}>
          {visible[k] ? <>
            {pin && <Steps fields={pin.fields} k={k} scale={scale} ghost />}
            <Steps fields={wave.fields} k={k} scale={scale} />
          </> : <small>Hidden</small>}
          <i className="waveCursor" style={{left:u*100+"%"}}/>
        </div>
        <output title={String(value)}>{compact(value)}</output>
      </div>;
    })}
  </div>;
}
