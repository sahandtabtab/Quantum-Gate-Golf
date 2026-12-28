import { blochVector, gateRotation, type Complex, type QubitState, type Vec3 } from "./quantum";

// The menu, Lab tabs, Continue and Next all follow this order.
export const LAB_MODES = [
  { mode: "interference", name: "Interference", copy: "Control interference between two paths." },
  { mode: "ensemble", name: "Ensemble", copy: "Steer 401 spins with one sequence." },
  { mode: "echo", name: "Spin echo", copy: "Bring drifting spins back into phase." },
  { mode: "open", name: "Open systems", copy: "Control a qubit as it loses coherence." },
  { mode: "control", name: "Pulse control", copy: "Shape the driving field over time." },
] as const;
export type ExperimentMode = typeof LAB_MODES[number]["mode"];

export type Experiment = {
  id: string;
  mode: ExperimentMode;
  title: string;
  mission: string;
  lesson: string;
  initial: Vec3;
  target: Vec3;
  metric: "Worst fidelity" | "State fidelity" | "Bright port" | "Dark port" | "Phase match";
  threshold: number;
  gateLimit: number;
  allowedGates: string[];
  preset: string[];
  solution: string[];
  noise?: "amplitude" | "rabi" | "detuning" | "static" | "drift" | "decay";
  waits?: number;
  storage?: number;
  exact?: boolean;
};

export type ExperimentFrame = {
  /** Members ordered from the most negative to the most positive offset. */
  vectors: Vec3[];
  mean: Vec3;
  /** Central member's instantaneous drive axis. Null for free evolution and channels. */
  axis: Vec3 | null;
  score: number;
  purity: number;
  coherence: number;
  /** Bright output probability in the interferometer, otherwise P(0). */
  probability: number;
  /** Interferometer arm B and its overlap with reference arm A (idle outside the interferometer). */
  spinor: QubitState;
  overlap: Complex;
  phase: number | null;
  gateIndex: number;
  gateProgress: number;
  time: number;
};

export type ExperimentRun = {
  duration: number;
  boundaries: number[];
  at: (normalizedTime: number) => ExperimentFrame;
  final: ExperimentFrame;
  solved: boolean;
  constraint: string | null;
};

type Waveform = { x: number; y: number; z: number; duration: number };
type GateInfo = { symbol: string; description: string; duration: number };

// Control fields use units of π radians per unit time. Keep full precision in
// the circuit so dragging a sample never silently rounds an angle or changes its sign.
export function waveformGate(x: number, y: number, z: number, duration = .25): string {
  if (![x, y, z].every((v) => Number.isFinite(v) && Math.abs(v) <= 1) || !(duration > 0 && Number.isFinite(duration))) {
    throw new Error("Use finite control components between −1 and 1 and a positive duration.");
  }
  return "field:" + [x, y, z, duration].join(",");
}

export function waveformInfo(name: string): Waveform {
  const fields = name.slice(6).split(",").map(Number);
  const [x, y, z, duration] = fields;
  if (!name.startsWith("field:") || fields.length !== 4 || waveformGate(x, y, z, duration) !== name) {
    throw new Error("Invalid control sample.");
  }
  return { x, y, z, duration };
}

export function gateInfo(name: string): GateInfo {
  switch (name) {
    case "WAIT": return { symbol: "τ", description: "Free precession for one interval", duration: 1 };
    case "DEPHASE": return { symbol: "T₂", description: "Pure dephasing for one half-life", duration: 1 };
    case "RELAX": return { symbol: "T₁", description: "Relaxation for one half-life", duration: 1 };
  }
  if (name.startsWith("field:")) {
    const { x, y, z, duration } = waveformInfo(name);
    return { symbol: "Ω", description: `π × (${x}, ${y}, ${z}) for ${duration}`, duration };
  }
  const { axis, angle } = gateRotation(name);
  const component = axis.findIndex((v) => Math.abs(v) > .99);
  const negative = axis[component] * angle < 0;
  const suffix = (negative ? "₋" : "") + ["ₓ", "ᵧ", "ᶻ"][component];
  const degrees = Math.round(Math.abs(angle) * 180 / Math.PI);
  const symbol = degrees === 180 ? "π" : degrees === 90 ? "(π/2)" : degrees === 45 ? "(π/4)" : `${degrees}°`;
  const direction = (negative ? "−" : "+") + "xyz"[component];
  return {
    symbol: symbol + suffix,
    description: `${degrees}° about ${direction}`,
    duration: Math.abs(angle) / Math.PI,
  };
}

const NORTH: Vec3 = [0, 0, 1];
const SOUTH: Vec3 = [0, 0, -1];
const EAST: Vec3 = [1, 0, 0];
const PLUS_Y: Vec3 = [0, 1, 0];
const HALF_PULSES = ["X90", "Y90", "XM90", "YM90", "X180", "Y180"];
const ECHO_PULSES = ["WAIT", "X180", "Y180", "X90", "Y90"];
const CHANNELS = ["DEPHASE", "RELAX", "X90", "Y90", "XM90", "YM90"];
const STATE = { metric: "State fidelity", threshold: .999 } as const;
const INVERSION = { initial: NORTH, target: SOUTH, metric: "Worst fidelity" } as const;
const INTERFEROMETER = { mode: "interference", initial: NORTH, target: NORTH, threshold: .999 } as const;
const CONTROL = { mode: "control", initial: NORTH, allowedGates: [] as string[], gateLimit: 8, exact: true } as const;

function hold(count: number, x: number, y: number, z = 0): string[] {
  return Array(count).fill(waveformGate(x, y, z));
}

const challenges: Experiment[] = [
  {
    ...INVERSION, id: "ensemble-inversion", mode: "ensemble", title: "Collective inversion",
    mission: "Invert 401 spins with pulse amplitude errors from −20% to +20%. Every spin must land near |1⟩.",
    lesson: "Each spin keeps its own error throughout the circuit. Orthogonal turns can bring the outliers back together.",
    noise: "amplitude", threshold: .99, gateLimit: 3, allowedGates: HALF_PULSES,
    preset: ["X180"], solution: ["Y90", "X180", "Y90"],
  },
  {
    id: "ensemble-tip", mode: "ensemble", title: "Equatorial focus",
    mission: "Bring every spin to +x despite a ±20% spread in pulse amplitude.",
    lesson: "An accurate ensemble mean can hide errors at the edges. The score follows the least accurate member.",
    initial: NORTH, target: EAST, noise: "amplitude", metric: "Worst fidelity", threshold: .998, gateLimit: 4,
    allowedGates: ["X45", "Y45", ...HALF_PULSES],
    preset: ["Y90"], solution: ["X45", "Y90", "XM90", "Y45"],
  },
  {
    ...INVERSION, id: "ensemble-detuning", mode: "ensemble", title: "Off resonance",
    mission: "Invert every spin with static detuning up to 20% of the drive strength.",
    lesson: "Each spin turns around a slightly tilted axis. Its offset along z stays fixed when the drive changes direction.",
    noise: "detuning", threshold: .999, gateLimit: 4, allowedGates: HALF_PULSES,
    preset: ["Y90", "X180", "Y90"], solution: ["X90", "Y180", "Y90", "X90"],
  },
  {
    ...STATE, id: "echo-static", mode: "echo", title: "Spin echo",
    mission: "Recover +x after two free intervals τ. Static detuning spreads the spins around the equator.",
    lesson: "A half-turn about x mirrors the phase offsets. Detuning acts only during the free intervals, so equal waits undo the drift.",
    initial: EAST, target: EAST, noise: "static", waits: 2, gateLimit: 3, allowedGates: ECHO_PULSES,
    preset: ["WAIT", "WAIT"], solution: ["WAIT", "X180", "WAIT"],
  },
  {
    ...STATE, id: "echo-drift", mode: "echo", title: "Drifting field",
    mission: "Recover +y after four intervals τ. Each spin’s detuning grows linearly with elapsed free time.",
    lesson: "Symmetrically placed refocusing pulses balance both the constant and linearly changing parts of the field.",
    initial: PLUS_Y, target: PLUS_Y, noise: "drift", waits: 4, gateLimit: 6, allowedGates: ECHO_PULSES,
    preset: ["WAIT", "WAIT", "Y180", "WAIT", "WAIT"],
    solution: ["WAIT", "Y180", "WAIT", "WAIT", "Y180", "WAIT"],
  },
  {
    ...STATE, id: "echo-decay", mode: "echo", title: "Fading echo",
    mission: "Refocus +x after two intervals τ with one pulse. Irreversible dephasing halves the recovered signal.",
    lesson: "The phases line up again, but transverse length is lost. Half the initial signal gives 75% fidelity to the pure target.",
    initial: EAST, target: EAST, noise: "decay", threshold: .75, waits: 2, gateLimit: 3, allowedGates: ECHO_PULSES,
    preset: ["WAIT", "Y180", "WAIT"], solution: ["WAIT", "X180", "WAIT"],
  },
  {
    ...STATE, id: "open-mixed", mode: "open", title: "Inside the sphere",
    mission: "Prepare a mixed state halfway up the z axis. Each T₂ step halves x and y. Each T₁ step halves the |1⟩ population.",
    lesson: "Unitary rotations preserve radius. Pure dephasing shrinks transverse components while leaving z intact.",
    initial: EAST, target: [0, 0, .5], gateLimit: 2, allowedGates: CHANNELS,
    preset: ["YM90", "DEPHASE"], solution: ["DEPHASE", "YM90"],
  },
  {
    ...STATE, id: "open-relax", mode: "open", title: "Energy loss",
    mission: "From |1⟩ reach (1/√2, 0, 1/2). Each T₁ step transfers half the excited population to |0⟩.",
    lesson: "Relaxation toward the north pole also shrinks transverse components by √(1/2). The order of the operations matters.",
    initial: SOUTH, target: [Math.SQRT1_2, 0, .5], gateLimit: 2, allowedGates: CHANNELS,
    preset: ["RELAX", "YM90"], solution: ["YM90", "RELAX"],
  },
  {
    ...STATE, id: "open-store", mode: "open", title: "Shelter the state",
    mission: "Recover +x after exactly two T₂ windows. Use up to two extra operations.",
    lesson: "Dephasing leaves population differences intact. A known equatorial state can wait on a pole without losing purity.",
    initial: EAST, target: EAST, storage: 2, gateLimit: 4, allowedGates: CHANNELS,
    preset: ["DEPHASE", "DEPHASE"], solution: ["Y90", "DEPHASE", "DEPHASE", "YM90"],
  },
  {
    ...INTERFEROMETER, id: "phase-dark", title: "The hidden sign", metric: "Dark port",
    mission: "Send all output to “Dark”. Can you reverse the interference pattern while returning the spin to its starting direction?",
    lesson: "A full 360° turn brings the Bloch vector back to the start but gives the spin state a minus sign. When the paths recombine, the two amplitudes cancel at “Bright” and add at “Dark”.",
    gateLimit: 2, allowedGates: HALF_PULSES, preset: ["X180"], solution: ["X180", "X180"],
  },
  {
    ...INTERFEROMETER, id: "phase-quadrature", title: "Quarter phase", metric: "Phase match",
    mission: "Return the spin on path B to |0⟩ with a phase of +π/2 relative to path A.",
    lesson: "At zero reference phase, both +π/2 and −π/2 split the output equally. Set the reference to +90° to see which one gives a “Bright” probability of 100%.",
    gateLimit: 2, allowedGates: HALF_PULSES, preset: ["Y180", "X180"], solution: ["X180", "Y180"],
  },
  {
    ...INTERFEROMETER, id: "phase-bright", title: "Double cover", metric: "Bright port",
    mission: "Restore the “Bright” output using exactly four pulses.",
    lesson: "Two full rotations around one axis restore the original spinor. Four half-turns around alternating axes can give the opposite sign.",
    gateLimit: 4, exact: true, allowedGates: ["X90", "Y90", "X180", "Y180"],
    preset: ["X180", "Y180", "X180", "Y180"], solution: ["X180", "X180", "X180", "X180"],
  },
  {
    ...CONTROL, ...STATE, id: "control-tip", title: "Pulse area",
    mission: "Shape a drive to take |0⟩ to +x. Driving one axis at strength 1 turns the spin through π/4 per sample.",
    lesson: "For a fixed axis, pulse area sets the angle. An integrated y drive of 1/2 gives a π/2 turn toward +x.",
    target: EAST, preset: hold(8, 0, .375), solution: hold(8, 0, .25),
  },
  {
    ...CONTROL, ...STATE, id: "control-phase", title: "Two directions",
    mission: "Reach the equator at 45° between +x and +y. Shape the transverse field and the z component.",
    lesson: "A z drive changes longitude once the state leaves the pole. Pulse area alone is insufficient when axes change.",
    target: [Math.SQRT1_2, Math.SQRT1_2, 0],
    preset: [...hold(4, 0, 0, .25), ...hold(4, 0, .5)],
    solution: [...hold(4, 0, .5), ...hold(4, 0, 0, .25)],
  },
  {
    ...CONTROL, ...INVERSION, id: "control-broadband", title: "Broadband inversion",
    mission: "Invert the whole ensemble despite a ±20% calibration error on all field components.",
    lesson: "A shaped drive can distribute sensitivity across several axes and reduce the error left at the end.",
    noise: "amplitude", threshold: .99, preset: [...hold(2, 0, 0), ...hold(4, 1, 0), ...hold(2, 0, 0)],
    solution: [...hold(2, 0, 1), ...hold(4, 1, 0), ...hold(2, 0, 1)],
  },
  {
    ...CONTROL, id: "control-rabi", title: "Rabi inhomogeneity",
    mission: "Reach +x across a ±20% spread in transverse drive strength. The z field stays calibrated.",
    lesson: "A simple quarter turn leaves slow spins short and fast spins past the equator. Try bracketing a y turn with opposite x drives, then finish along y. Flatten the fidelity curve across the full range.",
    target: EAST, noise: "rabi", metric: "Worst fidelity", threshold: .998,
    preset: [...hold(2, 0, 0), ...hold(2, 0, 1), ...hold(4, 0, 0)],
    solution: [...hold(1, 0, 0), ...hold(1, 1, 0), ...hold(2, 0, 1), ...hold(2, -1, 0), ...hold(1, 0, 1), ...hold(1, 0, 0)],
  },
  {
    ...CONTROL, ...INVERSION, id: "control-offset", title: "Resonance offsets",
    mission: "Invert all spins despite static offsets along z of ±20% of the full drive, even during idle slices.",
    lesson: "Each spin has its own tilted rotation axis. Try two equal x turns around a longer y turn. Extending the middle turn past 180° can bring both ends of the frequency range back to the south pole.",
    gateLimit: 10, noise: "detuning", threshold: .999,
    preset: [...hold(2, 1, 0), ...hold(4, 0, 1), ...hold(2, 1, 0), ...hold(2, 0, 0)],
    solution: [...hold(2, 1, 0), ...hold(6, 0, 1), ...hold(2, 1, 0)],
  },
];

export const EXPERIMENTS = LAB_MODES.flatMap(({ mode }) => challenges.filter(item => item.mode === mode));

export type Drive = { axis: Vec3; rate: number };
type Snapshot = { vectors: Vec3[]; spinor: QubitState };
type Segment = {
  name: string;
  start: number;
  duration: number;
  freeStart: number;
  drives: Drive[];
  before: Snapshot;
};

const OFFSETS = Array.from({ length: 401 }, (_, i) => (i - 200) / 200);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// An offset belongs to a particular spin throughout the entire sequence.
// Rectangular detuned pulses precess around the vector sum of drive and bias.
function pulseDrives(name: string, noise: Experiment["noise"], offsets: number[]): Drive[] {
  if (name === "WAIT" || name === "DEPHASE" || name === "RELAX") return [];
  let field: Vec3;
  if (name.startsWith("field:")) {
    const { x, y, z } = waveformInfo(name);
    field = [x, y, z];
  } else {
    const { axis, angle } = gateRotation(name);
    const sign = Math.sign(angle);
    field = [sign * axis[0], sign * axis[1], sign * axis[2]];
  }
  return offsets.map((offset): Drive => {
    // Rabi inhomogeneity scales only the transverse field. A static
    // resonance offset adds to the longitudinal field, even between pulses.
    const transverse = noise === "rabi" ? 1 + .2 * offset : 1;
    const x = transverse * field[0];
    const y = transverse * field[1];
    const z = field[2] + (noise === "detuning" ? .2 * offset : 0);
    const scale = noise === "amplitude" ? 1 + .2 * offset : 1;
    const norm = Math.hypot(x, y, z);
    const axis: Vec3 = norm ? [x / norm, y / norm, z / norm] : [0, 0, 0];
    return { axis, rate: Math.PI * norm * scale };
  });
}

// Rodrigues' formula, preserving the actual radius of a mixed state.
export function rotate(v: Vec3, { axis, rate }: Drive, elapsed: number): Vec3 {
  const [x, y, z] = v;
  const [a, b, c] = axis;
  const angle = rate * elapsed;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const projection = (1 - cos) * dot(axis, v);
  return [
    cos * x + sin * (b * z - c * y) + projection * a,
    cos * y + sin * (c * x - a * z) + projection * b,
    cos * z + sin * (a * y - b * x) + projection * c,
  ];
}

// The interferometer needs the full exp(−i θ n·σ/2). Reconstructing a
// spinor from the Bloch vector here would discard the relative phase.
export function rotateSpinor([a, b]: QubitState, { axis, rate }: Drive, elapsed: number): QubitState {
  const half = rate * elapsed / 2;
  const c = Math.cos(half);
  const s = Math.sin(half);
  const [x, y, z] = axis;
  return [
    {
      re: c * a.re + s * (z * a.im - y * b.re + x * b.im),
      im: c * a.im - s * (z * a.re + y * b.im + x * b.re),
    },
    {
      re: c * b.re + s * (y * a.re + x * a.im - z * b.im),
      im: c * b.im + s * (y * a.im - x * a.re + z * b.re),
    },
  ];
}

function evolve(exp: Experiment, segment: Segment, elapsed: number): Snapshot {
  const { name, freeStart, drives, before } = segment;
  if (exp.mode === "interference" && drives.length) {
    const spinor = rotateSpinor(before.spinor, drives[0], elapsed);
    return { spinor, vectors: [blochVector(spinor)] };
  }
  let vectors: Vec3[];
  if (name === "WAIT") {
    // Ideal echo pulses pause free evolution. During waits integrate the
    // frequency exactly, including the linear ramp ω(t) = ω₀ (1 + t/4).
    const drift = exp.noise === "drift" ? (freeStart + elapsed / 2) / 4 : 0;
    const phase = Math.PI * elapsed * (1 + drift);
    const decay = exp.noise === "decay" ? 2 ** (-elapsed / 2) : 1;
    vectors = before.vectors.map(([x, y, z], i) => {
      const angle = phase * (exp.noise ? OFFSETS[i] : 0);
      const c = decay * Math.cos(angle);
      const s = decay * Math.sin(angle);
      return [c * x - s * y, s * x + c * y, z];
    });
  } else if (name === "DEPHASE" || name === "RELAX") {
    // One time unit is one half-life. Amplitude damping attenuates
    // coherences by the square root of the excited population factor.
    const survival = 2 ** -elapsed;
    const relax = name === "RELAX";
    const transverse = relax ? Math.sqrt(survival) : survival;
    vectors = before.vectors.map(([x, y, z]) => [
      transverse * x, transverse * y, relax ? 1 - (1 - z) * survival : z,
    ]);
  } else {
    vectors = before.vectors.map((v, i) => rotate(v, drives[i], elapsed));
  }
  return { vectors, spinor: before.spinor };
}

// Squared Uhlmann fidelity of two qubit density matrices in Bloch coordinates.
function stateFidelity(v: Vec3, target: Vec3): number {
  const a = Math.max(0, 1 - dot(v, v));
  const b = Math.max(0, 1 - dot(target, target));
  return clamp((1 + dot(v, target) + Math.sqrt(a * b)) / 2);
}

// The reference path adds a phase φ before the two paths recombine.
// The bright port measures (1 + Re[e^(−iφ) ⟨0|ψ_B⟩]) / 2.
export function probeCoherence(overlap: Complex, referenceDegrees: number): Complex {
  const phi = referenceDegrees * Math.PI / 180;
  const c = Math.cos(phi), s = Math.sin(phi);
  return { re: overlap.re * c + overlap.im * s, im: overlap.im * c - overlap.re * s };
}

export function brightPort(overlap: Complex, referenceDegrees = 0) {
  return clamp((1 + probeCoherence(overlap, referenceDegrees).re) / 2);
}

function measure(exp: Experiment, { vectors, spinor }: Snapshot) {
  const mean: Vec3 = [0, 0, 0];
  let worst = 1;
  for (const v of vectors) {
    mean[0] += v[0];
    mean[1] += v[1];
    mean[2] += v[2];
    if (exp.metric === "Worst fidelity") worst = Math.min(worst, stateFidelity(v, exp.target));
  }
  for (let k = 0; k < 3; k++) mean[k] /= vectors.length;

  const overlap = spinor[0]; // <0|B> with arm A fixed at |0⟩
  const phase = Math.hypot(overlap.re, overlap.im) < 1e-12 ? null : Math.atan2(overlap.im, overlap.re);
  const probability = exp.mode === "interference" ? brightPort(overlap) : clamp((1 + mean[2]) / 2);
  const purity = clamp((1 + dot(mean, mean)) / 2);
  const coherence = clamp(Math.hypot(mean[0], mean[1]));
  let score: number;
  switch (exp.metric) {
    case "Bright port": score = probability; break;
    case "Dark port": score = 1 - probability; break;
    case "Phase match": score = brightPort(overlap, 90); break;
    case "Worst fidelity": score = worst; break;
    case "State fidelity": score = stateFidelity(mean, exp.target); break;
  }
  return { vectors, mean, score, purity, coherence, probability, spinor, overlap, phase };
}

function sequenceConstraint(exp: Experiment, gates: string[]): string | null {
  if (gates.length > exp.gateLimit) return `Use at most ${exp.gateLimit} operations.`;
  if (exp.exact && gates.length !== exp.gateLimit) return `Use exactly ${exp.gateLimit} operations.`;
  if (exp.waits && gates.filter((g) => g === "WAIT").length !== exp.waits) {
    return `Use exactly ${exp.waits} free intervals τ.`;
  }
  if (exp.storage && gates.filter((g) => g === "DEPHASE").length !== exp.storage) {
    return `Use exactly ${exp.storage} dephasing windows.`;
  }
  if (!gates.length) return "Add a pulse to begin.";
  if (exp.mode === "control") {
    if (gates.some((g) => !g.startsWith("field:") || waveformInfo(g).duration !== .25)) {
      return "Use quarter-interval field samples.";
    }
  } else if (gates.some((g) => !exp.allowedGates.includes(g))) {
    return "Use the available operations.";
  }
  return null;
}

export function reachesThreshold(score: number, threshold: number) {
  return score + 1e-12 >= threshold;
}

/** Cache only the segment boundaries. Sampling inside a segment is exact at
 * any frame rate, including during reverse playback and random access. */
export function simulateExperiment(exp: Experiment, gates: string[]): ExperimentRun {
  const offsets = exp.noise ? OFFSETS : [0];
  const initial: Snapshot = {
    vectors: offsets.map(() => [...exp.initial]),
    spinor: [{ re: 1, im: 0 }, { re: 0, im: 0 }],
  };
  const segments: Segment[] = [];
  let before = initial;
  let duration = 0;
  let freeStart = 0;
  for (const name of gates) {
    const segment = {
      name, start: duration, duration: gateInfo(name).duration, freeStart,
      drives: pulseDrives(name, exp.noise, offsets), before,
    };
    segments.push(segment);
    before = evolve(exp, segment, segment.duration);
    duration += segment.duration;
    if (name === "WAIT") freeStart += segment.duration;
  }
  const boundaries = [...segments.map((s) => s.start / duration), duration ? 1 : 0];
  function at(normalizedTime: number): ExperimentFrame {
    const t = clamp(normalizedTime);
    const time = t * duration;
    if (!segments.length) {
      return { ...measure(exp, initial), time, axis: null, gateIndex: -1, gateProgress: 0 };
    }
    let gateIndex = 0;
    while (gateIndex + 1 < segments.length && boundaries[gateIndex + 1] <= t) gateIndex++;
    const segment = segments[gateIndex];
    const drive = segment.drives[Math.floor(offsets.length / 2)];
    const axis = drive?.rate ? drive.axis : null;
    const gateProgress = t === 1 ? 1 : clamp((time - segment.start) / segment.duration);
    const sample = t === 1 ? before : evolve(exp, segment, gateProgress * segment.duration);
    return { ...measure(exp, sample), axis, gateIndex, gateProgress, time };
  }
  const final = at(1);
  const constraint = sequenceConstraint(exp, gates);
  const solved = !constraint && reachesThreshold(final.score, exp.threshold);
  return { duration, boundaries, at, final, solved, constraint };
}
