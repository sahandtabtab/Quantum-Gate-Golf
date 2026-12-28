import { useEffect, useState } from "react";
import { axes, DEFAULT_RABI_HZ, initialPulse, TAU, type Pulse } from "./pulse";
import type { Vec3 } from "./quantum";

export type Wave = Pulse & {
  normalized: boolean;
  factors: Vec3;
  range: number;
};
export const factor = (p: Wave, k: number) => p.normalized ? p.factors[k] : 1;

export function defaultWave(): Wave {
  const omega = TAU * DEFAULT_RABI_HZ;
  return { ...initialPulse(), normalized: true, range: 1, factors: [omega, omega, omega] };
}

function waveform(p: Pulse): Wave {
  return { ...p, normalized: false, range: TAU, factors: [TAU, TAU, TAU] };
}

// If a numeric edit or preset exceeds the current range, show its full
// height. Reducing a drawing range never clips the underlying samples.
export function extent(p: Wave, pin?: Wave) {
  let m = p.range;
  for (const w of pin ? [p, pin] : [p]) {
    for (const v of w.fields) for (const k of axes) m = Math.max(m, Math.abs(v[k] / factor(p,k)));
  }
  return m;
}
export function representation(p: Wave, normalized: boolean): Wave {
  const next = { ...p, normalized, range: normalized ? 1 : p.range * Math.max(...p.factors) };
  return {...next, range: extent(next)};
}
export function setMultiplier(p: Wave, k: number, value: number): Wave {
  const factors: Vec3 = [...p.factors];
  factors[k] = value;
  return { ...p, factors, fields: p.fields.map(v => {
    const next: Vec3 = [...v];
    next[k] *= value / p.factors[k];
    return next;
  }) };
}

type Entry = { name: string; wave: Wave };
const key = "qubit-golf-pulse-drafts-v1";
function valid(p: Wave) {
  const bounded = (x: number) => Number.isFinite(x) && Math.abs(x) <= 1e12;
  const triple = (v: Vec3) => Array.isArray(v) && v.length === 3 && v.every(bounded);
  const e = p?.ensemble;
  return p && e && Array.isArray(p.fields) && p.fields.length > 0 && p.fields.length <= 1024 &&
    p.fields.every(triple) && triple(p.factors) && p.factors.every(x => x > 0) &&
    Array.isArray(p.enabled) && p.enabled.length === 3 && p.enabled.every(x=>typeof x === "boolean") &&
    typeof p.normalized === "boolean" && ["single","probes","ensemble"].includes(p.mode) &&
    ["rabi","offset","both","global"].includes(e.kind) && ["gaussian","uniform"].includes(e.distribution) &&
    Number.isInteger(e.count) && e.count > 0 && e.count <= 401 &&
    [p.duration,p.theta,p.phi,p.offset,p.hz,p.range,e.center,e.spread,e.width,e.scale].every(bounded) &&
    p.duration > 0 && p.range > 0;
}
function read() {
  let draft = defaultWave(), library: Entry[] = [];
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (valid(data.draft)) draft = data.draft;
    if (Array.isArray(data.library)) library = data.library.filter((x: Entry) => typeof x?.name === "string" && valid(x.wave));
  } catch { /* A damaged or unavailable store doesn't block free play. */ }
  return { draft, library };
}

export function useWaveDraft(imported?: Pulse) {
  const [saved] = useState(read);
  const [draft, set] = useState(() => imported ? waveform(imported) : saved.draft);
  const [library, update] = useState(saved.library);
  const [past, back] = useState<Wave[]>(imported ? [saved.draft] : []);
  const [future, forward] = useState<Wave[]>([]);
  const [storageError, warn] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({draft, library}));
      warn(false);
    } catch { warn(true); }
  }, [draft, library]);

  function commit(next: Wave) {
    back([...past.slice(-47), draft]);
    forward([]);
    set(next);
  }
  function undo(redo = false) {
    const stack = redo ? future : past;
    if (!stack.length) return;
    set(stack.at(-1)!);
    if (redo) { forward(future.slice(0,-1)); back([...past,draft]); }
    else { back(past.slice(0,-1)); forward([...future,draft]); }
  }
  function save(name: string, duplicate: boolean) {
    let title = name.trim() || "Waveform";
    if (duplicate) {
      const base = title + " copy";
      title = base;
      for (let i=2; library.some(x => x.name === title); i++) title = base + " " + i;
    }
    update([{name:title,wave:draft},...library.filter(x=>x.name!==title)]);
    return title;
  }
  return { draft, commit, undo, canUndo: !!past.length, canRedo: !!future.length, library, save, storageError };
}
