import { rotate, rotateSpinor, waveformInfo, type Drive, type Experiment } from "./dynamics";
import { applyMatrix, fidelity, gateFidelity, INITIAL_STATE, stateFromBloch,
  type Matrix2, type Vec3 } from "./quantum";

export const TAU = 2 * Math.PI;
export const axes = [0, 1, 2] as const;
export const probes: Vec3[] = [[0, 0, 1], [1, 0, 0], [0, 1, 0]];
export const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x));
export type Spin = { scale: number; delta: number; global: boolean; id: number };
export type Pulse = {
  // Physical rotating-frame samples, radians per second. Presentation units
  // never enter the integrator. All five source missions use equal slices.
  fields: Vec3[];
  duration: number;
  enabled: boolean[];
  theta: number;
  phi: number;
  offset: number;
  hz: number;
  mode: "single" | "probes" | "ensemble";
  ensemble: {
    kind: "rabi" | "offset" | "both" | "global";
    count: number;
    distribution: "uniform" | "gaussian";
    scale: number;
    spread: number;
    center: number;
    width: number;
  };
};

export const presets = ["Raised cosine", "Rectangular", "Gaussian", "Sinc", "Rotating transverse", "Chirped", "Composite"] as const;
export type Preset = typeof presets[number];

// Midpoint samples. The equally spaced cosine samples sum to zero, so
// the raised cosine is an exact pi pulse even at low resolution.
export function shape(name: Preset, n: number, duration: number): Vec3[] {
  const a = Math.PI / duration;
  return Array.from({ length: n }, (_, i): Vec3 => {
    const u = (i + .5) / n;
    const x = u - .5;
    const q = 8 * Math.PI * x;
    switch (name) {
      case "Rectangular": return [a, 0, 0];
      case "Gaussian": return [3 * a * Math.exp(-28 * x * x), 0, 0];
      case "Sinc": return [4 * a * (q ? Math.sin(q) / q : 1), 0, 0];
      case "Rotating transverse": return [a * Math.cos(TAU * u), -a * Math.sin(TAU * u), 0];
      case "Chirped": return [3 * a * Math.cos(q * x), -3 * a * Math.sin(q * x), 0];
      case "Composite": return Math.abs(x) > .25 ? [2 * a, 0, 0] : [0, 2 * a, 0];
      case "Raised cosine": return [a * (1 - Math.cos(TAU * u)), 0, 0];
    }
  });
}

export const DEFAULT_RABI_HZ = 10_000;

export function initialPulse(): Pulse {
  const duration = 1 / (2 * DEFAULT_RABI_HZ);
  return {
    duration, fields: shape("Rectangular", 256, duration), enabled: [true, true, true],
    theta: 0, phi: 0, offset: 0, hz: 10_000_000, mode: "single",
    ensemble: { kind: "rabi", count: 101, distribution: "uniform",
      scale: 1, spread: .2, center: 0, width: Math.PI / duration },
  };
}

export function importPulse(exp: Experiment, gates: string[]): Pulse {
  const p = initialPulse();
  const samples = gates.map(waveformInfo);
  const [x, y, z] = exp.initial;
  if (exp.mode !== "control" || !samples.length || samples.some(s => s.duration !== samples[0].duration))
    throw new Error("Expected equal Pulse control slices.");
  // Lab rotates by +π d Δt. Here H = −b·σ/2, so b = −π d.
  // Keep the broadband mission's all-axis error distinct from Rabi spread.
  // Keep the original slow lab-frame reference for second-long missions.
  return { ...p, hz: 3, duration: samples[0].duration * samples.length,
    theta: Math.acos(z) * 360 / TAU, phi: Math.atan2(y, x) * 360 / TAU,
    fields: samples.map(s => [-Math.PI * s.x, -Math.PI * s.y, -Math.PI * s.z]),
    mode: exp.noise ? "ensemble" : "single",
    ensemble: { ...p.ensemble, count: 401, width: .2 * Math.PI,
      kind: exp.noise === "amplitude" ? "global" : exp.noise === "detuning" ? "offset" : "rabi" } };
}

// Average the old piecewise-constant waveform over each new cell.
// Preserves each component's area, including non-integer resolution ratios.
export function resample(fields: Vec3[], n: number): Vec3[] {
  return Array.from({length: n}, (_, i) => {
    const v: Vec3 = [0, 0, 0];
    const lo = i * fields.length, hi = lo + fields.length;
    for (let j = Math.floor(lo / n); j * n < hi; j++) {
      const w = (Math.min(hi, (j + 1) * n) - Math.max(lo, j * n)) / fields.length;
      for (const k of axes) v[k] += fields[j][k] * w;
    }
    return v;
  });
}

export function polar(v: Vec3): [number, number] {
  return [Math.acos(clamp(v[2], -1, 1)), Math.atan2(v[1], v[0])];
}
export function vector(theta: number, phi: number): Vec3 {
  return [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
}

const ideal: Spin = { id: 0, scale: 1, delta: 0, global: false };
function gcd(a: number, b: number): number { return b ? gcd(b, a % b) : a; }
export function members(p: Pulse): Spin[] {
  if (p.mode !== "ensemble") return [ideal];
  const e = p.ensemble;
  // Stratified quantiles, repeatable even while drawing. Permute the second
  // marginal in a combined sweep so the two errors aren't locked together.
  let stride = Math.max(1, Math.round(e.count * .618));
  while (gcd(stride, e.count) !== 1) stride++;
  const density = (j: number) => {
    if (e.count === 1) return 0;
    if (e.distribution === "uniform") return 2 * j / (e.count - 1) - 1;
    // Invert the standard normal CDF using a bisection over ±4σ.
    const prob = (j + .5) / e.count;
    let lo = -4, hi = 4;
    for (let k = 0; k < 24; k++) {
      const x = (lo + hi) / 2;
      const t = 1 / (1 + .2316419 * Math.abs(x));
      const tail = Math.exp(-x*x/2) / Math.sqrt(TAU) * t *
        (.319381530 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      if ((x < 0 ? tail : 1 - tail) < prob) lo = x; else hi = x;
    }
    return (lo + hi) / 2;
  };
  return Array.from({ length: e.count }, (_, id) => ({
    id, global: e.kind === "global",
    scale: e.kind === "offset" ? 1 : e.scale + e.spread * density(id),
    // The first lab member has negative *drive* detuning, hence positive b_z.
    delta: e.kind === "offset" || e.kind === "both"
      ? e.center - e.width * density(e.kind === "both" ? id * stride % e.count : id) : 0,
  }));
}

export function field(p: Pulse, i: number, spin = ideal): Vec3 {
  const [x, y, z] = p.fields[i];
  return [p.enabled[0] ? x * spin.scale : 0, p.enabled[1] ? y * spin.scale : 0,
    (p.enabled[2] ? z * (spin.global ? spin.scale : 1) : 0) + p.offset + spin.delta];
}
function drive(v: Vec3): Drive {
  const norm = Math.hypot(...v);
  return { rate: -norm, axis: norm ? [v[0]/norm, v[1]/norm, v[2]/norm] : [0, 0, 0] };
}
const zAxis: Vec3 = [0, 0, 1];
export function inFrame(v: Vec3, omega: number, time: number): Vec3 {
  return omega ? rotate(v, {axis: zAxis, rate: -omega}, time) : v;
}
export function totalField(b: Vec3, omega: number, time: number): Vec3 {
  const [x, y, z] = inFrame(b, omega, time);
  return [x, y, z + omega];
}
export function initial(p: Pulse) {
  return p.mode === "probes" ? probes : [vector(p.theta * TAU / 360, p.phi * TAU / 360)];
}
function mean(v: Vec3[]): Vec3 {
  if (v.length === 1) return v[0];
  let x = 0, y = 0, z = 0;
  for (const m of v) { x += m[0]; y += m[1]; z += m[2]; }
  return [x / v.length, y / v.length, z / v.length];
}

export type Evolution = ReturnType<typeof evolvePulse>;
type Boundary = { states: Vec3[]; mean: Vec3; maxRate: number };
type Cache = { pulse: Pulse; boundaries: Boundary[]; spins: Spin[]; key: string };

// Only complete sample boundaries are shared. New strokes cannot mutate
// an older run, a pinned reference, or the last full-resolution result.
export function evolvePulse(pulse: Pulse, preview = false, previous?: Cache, inspect = -1) {
  const p = pulse, n = p.fields.length, dt = p.duration / n;
  const inputs = initial(p);
  const all = members(p);
  const spins = preview && all.length > 25
    ? all.filter(s => s.id === inspect || s.id === Math.round(Math.round(s.id * 24 / (all.length-1)) * (all.length-1) / 24))
    : all;
  const key = JSON.stringify([p.mode, inputs, p.enabled, dt, p.offset, spins]);
  const start = p.mode === "ensemble" ? spins.map(() => inputs[0]) : inputs;
  let prefix = 0;
  if (previous?.key === key) {
    while (prefix < n && previous.pulse.fields[prefix] === p.fields[prefix]) prefix++;
  }
  const boundaries: Boundary[] = prefix ? previous!.boundaries.slice(0, prefix + 1)
    : [{ states: start, mean: start[0], maxRate: 0 }];
  const isEnsemble = p.mode === "ensemble";
  for (let i = prefix; i < n; i++) {
    let maxRate = 0;
    const states = boundaries[i].states.map((v, k) => {
      const d = drive(field(p, i, spins[k]));
      maxRate = Math.max(maxRate, -d.rate);
      return rotate(v, d, dt);
    });
    boundaries.push({ states, mean: isEnsemble ? mean(states) : states[0], maxRate });
  }
  function at(u: number, omega = 0) {
    const pos = clamp(u) * n, index = Math.min(n - 1, Math.floor(pos));
    const time = clamp(u) * p.duration;
    const before = boundaries[Math.floor(pos)];
    const elapsed = (pos % 1) * dt;
    const raw = elapsed ? before.states.map((v, k) => rotate(v, drive(field(p, index, spins[k])), elapsed)) : before.states;
    const states = omega ? raw.map(v => inFrame(v, omega, time)) : raw;
    const average = !isEnsemble ? states[0] : elapsed ? mean(states) : inFrame(before.mean, omega, time);
    return { time, index, states, mean: average };
  }
  return { pulse, spins, key, boundaries, prefix, at };
}

export type Trace = ReturnType<typeof tracePulse>;
export type Moment = ReturnType<Evolution["at"]>;
export function arrows(run: Evolution, frame: Moment, inspect = -1): Vec3[] {
  if (run.pulse.mode !== "ensemble") return frame.states;
  const k = run.spins.findIndex(s => s.id === inspect);
  return k < 0 ? [frame.mean] : [frame.mean, frame.states[k]];
}

// The step bound covers both the programmed rotation and frame rotation.
// Never draw an under-sampled spiral. Extreme ranges still allow exact seeks.
export function tracePulse(run: Evolution, omega: number, inspect = -1) {
  const p = run.pulse, n = p.fields.length;
  const times: number[] = [];
  const first = arrows(run, run.at(0), inspect);
  const paths: Vec3[][] = first.map(() => []);
  const stepCounts = run.boundaries.slice(1).map(b => Math.max(1,
    Math.ceil((b.maxRate + Math.abs(omega)) * p.duration * 40 / (TAU * n))));
  const limited = stepCounts.reduce((a, b) => a + b, 0) > 16384;
  const peak = run.boundaries.reduce((a, b) => Math.max(a, b.maxRate), 0) + Math.abs(omega);
  if (!limited) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < stepCounts[i]; j++) {
        const u = (i + j / stepCounts[i]) / n;
        times.push(u);
        const values = j ? arrows(run, run.at(u, omega), inspect) :
          arrows(run, { ...run.boundaries[i], index: i, time: u * p.duration }, inspect)
            .map(v => inFrame(v, omega, u * p.duration));
        paths.forEach((path, k) => path.push(values[k]));
      }
    }
  }
  const end = arrows(run, run.at(1, omega), inspect);
  if (!limited) {
    times.push(1);
    paths.forEach((path, k) => path.push(end[k]));
  }
  return { times, paths, end, limited, peak };
}

// Hundreds of lab-frame turns would obscure the sphere. Sample a small
// window around the exact playhead instead, with the same angular step bound.
export function visibleTrace(trace: Trace, run: Evolution, omega: number, inspect: number, u: number): Trace {
  if (!trace.limited) return trace;
  const step = TAU / (40 * trace.peak * run.pulse.duration);
  const times: number[] = [];
  const paths: Vec3[][] = trace.paths.map(()=>[]);
  for (let j=-40; j<=40; j++) {
    const t = u + j * step;
    if (t < 0 || t > 1) continue;
    times.push(t);
    arrows(run,run.at(t,omega),inspect).forEach((v,k)=>paths[k].push(v));
  }
  return {...trace,times,paths};
}

// Evolve an entire SU(2) column. Its orthogonal partner with determinant
// one fixes the second column, including the sign of a complete 2π turn.
export function unitary(p: Pulse, u: number, omega = 0, spin = ideal): Matrix2 {
  const pos = clamp(u) * p.fields.length;
  let state = INITIAL_STATE;
  for (let i = 0; i < pos; i++) {
    state = rotateSpinor(state, drive(field(p, i, spin)), Math.min(1, pos - i) * p.duration / p.fields.length);
  }
  const [a, b] = rotateSpinor(state, {axis: zAxis, rate: -omega}, u * p.duration);
  return [[a, {re: -b.re, im: b.im}], [b, {re: a.re, im: -a.im}]];
}

export function spinor(p: Pulse, matrix: Matrix2, probe: number) {
  return applyMatrix(stateFromBloch(...polar(initial(p)[probe] ?? initial(p)[0])), matrix);
}
export function comparePulses(p: Pulse, pin: Pulse, omega: number, probe = 0) {
  const a = unitary(p, 1, omega), b = unitary(pin, 1, omega);
  return { gate: gateFidelity(a, b), state: fidelity(spinor(p, a, probe), spinor(pin, b, probe)) };
}

export function response(p: Pulse, scale: number, delta: number, omega: number): Vec3 {
  const spin = { ...ideal, scale, delta, global: p.ensemble.kind === "global" };
  let v = initial(p)[0];
  for (let i = 0; i < p.fields.length; i++) v = rotate(v, drive(field(p, i, spin)), p.duration / p.fields.length);
  return inFrame(v, omega, p.duration);
}
