import { STANDARD_GATES, type Complex, type Matrix2, type Vec3 } from "./quantum";

export type Qubit = "A" | "B";
export type Basis = "X" | "Y" | "Z";
export type PairBasis = Basis;
export type PairGate = `${"H" | "X" | "Y" | "Z" | "S" | "SDG" | "T" | "TDG"}${Qubit}`
  | "CNOT_AB" | "CNOT_BA" | "CZ" | "SWAP";
/** A is the leading bit, so the order is |00⟩, |01⟩, |10⟩, |11⟩. */
export type PairState = [Complex, Complex, Complex, Complex];
export type PairProbabilities = [number, number, number, number];
export type PairPuzzle = {
  id: string;
  title: string;
  mission: string;
  lesson: string;
  initial: PairState;
  initialLabel: string;
  target: PairState | null;
  targetLabel: string;
  gateLimit: number;
  allowedGates: PairGate[];
  solution: PairGate[];
};
export type PairGateInfo = {
  symbol: string;
  description: string;
  duration: number;
  qubits: Qubit[];
};
export type PairFrame = {
  state: PairState;
  a: Vec3;
  b: Vec3;
  probabilities: PairProbabilities;
  /** Expectations of X⊗X, Y⊗Y and Z⊗Z, respectively. */
  correlations: Vec3;
  concurrence: number;
  /** Each reduced state has this purity, even when the pair is pure. */
  purity: number;
  score: number | null;
  axisA: Vec3 | null;
  axisB: Vec3 | null;
  gateIndex: number;
  gateProgress: number;
  time: number;
};
export type PairRun = {
  duration: number;
  boundaries: number[];
  at: (normalizedTime: number) => PairFrame;
  final: PairFrame;
  solved: boolean;
  constraint: string | null;
};

export const pairThreshold = .999;

const complex = (re: number, im = 0): Complex => ({ re, im });
const add = (a: Complex, b: Complex) => complex(a.re + b.re, a.im + b.im);
const scale = (a: Complex, n: number) => complex(a.re * n, a.im * n);
const mul = (a: Complex, b: Complex) => complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const conjugate = (a: Complex) => complex(a.re, -a.im);
const inner = (a: Complex, b: Complex) => mul(conjugate(a), b);
const abs2 = (a: Complex) => a.re ** 2 + a.im ** 2;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

function ket(...amplitudes: [number | Complex, number | Complex, number | Complex, number | Complex]): PairState {
  const values = amplitudes.map((v) => typeof v === "number" ? complex(v) : v);
  const norm = Math.sqrt(values.reduce((sum, v) => sum + abs2(v), 0));
  return values.map((v) => scale(v, 1 / norm)) as PairState;
}

const i = complex(0, 1);
const ZERO = { initial: ket(1, 0, 0, 0), initialLabel: "|00⟩" };
const PHI = ket(1, 0, 0, 1);
const SINGLET = ket(0, 1, -1, 0);
const BOTH: PairGate[] = ["HA", "HB", "XA", "XB", "CNOT_AB", "CNOT_BA"];

export const PAIR_PUZZLES: PairPuzzle[] = [
  {
    ...ZERO, id: "pair-bell", title: "Shared fate",
    mission: "Make 00 and 11 equally likely with matching phases. Either qubit alone should look random.",
    lesson: "A Hadamard splits one amplitude. A controlled flip links the two outcomes. Both local Bloch vectors vanish, yet the joint state is pure.",
    target: PHI, targetLabel: "(|00⟩ + |11⟩) / √2",
    gateLimit: 2, allowedGates: BOTH, solution: ["HA", "CNOT_AB"],
  },
  {
    ...ZERO, id: "pair-parity", title: "Opposite outcomes",
    mission: "Build a pair that always disagrees in Z and always agrees in X.",
    lesson: "Flipping either member exchanges the even and odd outcomes. Change both detectors to X to see the surviving agreement.",
    target: ket(0, 1, 1, 0), targetLabel: "(|01⟩ + |10⟩) / √2",
    gateLimit: 3, allowedGates: ["HA", "HB", "XA", "XB", "ZA", "ZB", "CNOT_BA", "CZ"],
    solution: ["HB", "CNOT_BA", "XA"],
  },
  {
    id: "pair-sign", title: "The invisible sign",
    mission: "Turn the linked pair into a singlet. Both qubits must disagree in X, Y and Z.",
    lesson: "The relative minus sign is invisible in Z counts. It flips the X and Y correlations compared with the positive odd pair.",
    initial: PHI, initialLabel: "(|00⟩ + |11⟩) / √2",
    target: SINGLET, targetLabel: "(|01⟩ − |10⟩) / √2",
    gateLimit: 2, allowedGates: ["HA", "HB", "XA", "XB", "CNOT_AB", "CZ"],
    solution: ["CZ", "XB"],
  },
  {
    ...ZERO, id: "pair-quarter", title: "Quarter turn",
    mission: "Keep just the odd outcomes and put |10⟩ a quarter turn ahead of |01⟩.",
    lesson: "Each S multiplies the amplitudes with a 1 on its wire by i. Set A to Y and B to X to reveal perfect agreement.",
    target: ket(0, 1, i, 0), targetLabel: "(|01⟩ + i|10⟩) / √2",
    gateLimit: 4, allowedGates: [...BOTH, "SA", "SB"], solution: ["HA", "CNOT_AB", "XB", "SA"],
  },
  {
    id: "pair-decode", title: "Bell decoder",
    mission: "Decode the singlet into two definite ones. Only B can control the flip.",
    lesson: "A controlled flip extracts the parity bit. The remaining relative sign becomes a second readable bit through a Hadamard.",
    initial: SINGLET, initialLabel: "(|01⟩ − |10⟩) / √2",
    target: ket(0, 0, 0, 1), targetLabel: "|11⟩",
    gateLimit: 2, allowedGates: ["HA", "HB", "XA", "XB", "CNOT_BA", "CZ"], solution: ["CNOT_BA", "HB"],
  },
  {
    ...ZERO, id: "pair-checker", title: "Checkered phase",
    mission: "Make all four Z outcomes equally likely with only |11⟩ out of phase.",
    lesson: "CZ leaves all Z probabilities intact. Its conditional sign can turn two independent superpositions into a maximally entangled pair.",
    target: ket(1, 1, 1, -1), targetLabel: "(|00⟩ + |01⟩ + |10⟩ − |11⟩) / 2",
    gateLimit: 3, allowedGates: ["HA", "HB", "XA", "XB", "ZA", "ZB", "CZ", "SWAP"], solution: ["HA", "HB", "CZ"],
  },
  {
    ...ZERO, id: "pair-kick", title: "Phase kickback",
    mission: "Set both qubits to the negative X eigenstate. Only B has a direct bit flip.",
    lesson: "X gives |−⟩ a minus sign. With B in |−⟩, a controlled flip writes this sign onto A’s |1⟩ amplitude and leaves B unchanged.",
    target: ket(1, -1, -1, 1), targetLabel: "|−⟩ ⊗ |−⟩",
    gateLimit: 4, allowedGates: ["HA", "HB", "XB", "SB", "CNOT_AB", "CNOT_BA"], solution: ["XB", "HB", "HA", "CNOT_AB"],
  },
  {
    id: "pair-relay", title: "Quantum relay",
    mission: "Transfer A’s positive Y state to B and return A to |0⟩ without a SWAP gate.",
    lesson: "One controlled flip spreads the phase across the pair. Reversing the control moves the state onto the empty wire and clears the source.",
    initial: ket(1, 0, i, 0), initialLabel: "(|00⟩ + i|10⟩) / √2",
    target: ket(1, i, 0, 0), targetLabel: "(|00⟩ + i|01⟩) / √2",
    gateLimit: 2, allowedGates: BOTH, solution: ["CNOT_AB", "CNOT_BA"],
  },
  {
    id: "pair-swap", title: "Exchange",
    mission: "Move the quarter turn to A and add a minus sign to the joint |11⟩ amplitude.",
    lesson: "SWAP exchanges the two wires, including their phases. CZ acts symmetrically, so these operations work in either order.",
    initial: ket(1, i, 1, i), initialLabel: "(|00⟩ + i|01⟩ + |10⟩ + i|11⟩) / 2",
    target: ket(1, 1, i, complex(0, -1)), targetLabel: "(|00⟩ + |01⟩ + i|10⟩ − i|11⟩) / 2",
    gateLimit: 2, allowedGates: [...BOTH, "SWAP", "CZ"], solution: ["SWAP", "CZ"],
  },
  {
    ...ZERO, id: "pair-partial", title: "Faint link",
    mission: "Link the even outcomes with unequal weights. Aim for a concurrence of 1/√2 and a negative quarter turn on |11⟩.",
    lesson: "Hadamards can convert a T phase into a small X rotation. A controlled flip then shares the unequal amplitudes. Both Bloch vectors retain some length.",
    target: ket(Math.cos(Math.PI / 8), 0, 0, complex(0, -Math.sin(Math.PI / 8))),
    targetLabel: "cos(π/8)|00⟩ − i sin(π/8)|11⟩",
    gateLimit: 4, allowedGates: [...BOTH, "TA", "TB", "SA", "SB"], solution: ["HA", "TA", "HA", "CNOT_AB"],
  },
  {
    id: "pair-unwind", title: "Unwind",
    mission: "Remove the conditional sign and decode the remaining phases into |01⟩.",
    lesson: "After the conditional sign is removed, the two local Bloch vectors regain full length. An inverse S subtracts a quarter turn before decoding in X.",
    initial: ket(1, -1, i, i), initialLabel: "(|00⟩ − |01⟩ + i|10⟩ + i|11⟩) / 2",
    target: ket(0, 1, 0, 0), targetLabel: "|01⟩",
    gateLimit: 4, allowedGates: ["HA", "HB", "SA", "SB", "SDGA", "SDGB", "CZ", "SWAP", "CNOT_AB", "CNOT_BA"],
    solution: ["CZ", "SDGA", "HA", "HB"],
  },
  {
    ...ZERO, id: "pair-weave", title: "Woven phase",
    mission: "Split into four equal outcomes. Give only |11⟩ a quarter turn using local phases and controlled flips.",
    lesson: "For bits a and b, a + b − (a XOR b) = 2ab. Two T phases and an inverse T on the parity bit give exactly the conditional quarter turn.",
    target: ket(1, 1, 1, i), targetLabel: "(|00⟩ + |01⟩ + |10⟩ + i|11⟩) / 2",
    gateLimit: 7, allowedGates: ["HA", "HB", "TA", "TB", "TDGA", "TDGB", "SA", "SB", "CNOT_AB", "CNOT_BA"],
    solution: ["HA", "HB", "TA", "TB", "CNOT_AB", "TDGB", "CNOT_AB"],
  },
];

export const PAIR_SANDBOX: PairPuzzle = {
  ...ZERO, id: "pair-sandbox", title: "Pair sandbox",
  mission: "Build a circuit, change the detector bases and measure either qubit.",
  lesson: "Each Bloch vector describes one qubit. When the vectors shrink, more of the pair’s information lives in the correlations.",
  target: null, targetLabel: "Free play", gateLimit: 10, solution: [],
  allowedGates: [
    "HA", "HB", "XA", "XB", "YA", "YB", "ZA", "ZB",
    "SA", "SB", "SDGA", "SDGB", "TA", "TB", "TDGA", "TDGB",
    "CNOT_AB", "CNOT_BA", "CZ", "SWAP",
  ],
};

export function pairGateInfo(gate: PairGate): PairGateInfo {
  switch (gate) {
    case "CNOT_AB": return { symbol: "A→B", description: "Flip B when A is 1", duration: 1, qubits: ["A", "B"] };
    case "CNOT_BA": return { symbol: "B→A", description: "Flip A when B is 1", duration: 1, qubits: ["B", "A"] };
    case "CZ": return { symbol: "CZ", description: "Reverse the sign of |11⟩", duration: 1, qubits: ["A", "B"] };
    case "SWAP": return { symbol: "SWAP", description: "Exchange A and B", duration: 1, qubits: ["A", "B"] };
  }
  const { symbol, description, rotation } = STANDARD_GATES[gate.slice(0, -1)];
  const qubit = gate.slice(-1) as Qubit;
  return { symbol, description: `${description} on ${qubit}`, duration: Math.abs(rotation.angle) / Math.PI, qubits: [qubit] };
}

function local(state: PairState, qubit: Qubit, [[aa, ab], [ba, bb]]: Matrix2): PairState {
  const result = [...state] as PairState;
  const mask = qubit === "A" ? 2 : 1;
  for (let j = 0; j < 4; j++) {
    if (j & mask) continue;
    const first = state[j];
    const second = state[j | mask];
    result[j] = add(mul(aa, first), mul(ab, second));
    result[j | mask] = add(mul(ba, first), mul(bb, second));
  }
  return result;
}

/** Continuous ideal gate paths. For any involution G the −1 eigenspace
 * picks up exp(iπt) while the +1 eigenspace stays fixed. This gives a
 * unitary path even for partial SWAP and controlled flips. */
export function applyPairGate(state: PairState, gate: PairGate, progress = 1): PairState {
  const t = clamp(progress);
  if (t === 0) return state;
  const [a, b, c, d] = state;
  let end: PairState;
  switch (gate) {
    case "CNOT_AB": end = [a, b, d, c]; break;
    case "CNOT_BA": end = [a, d, c, b]; break;
    case "SWAP": end = [a, c, b, d]; break;
    case "CZ": end = [a, b, c, scale(d, -1)]; break;
    default: {
      const { rotation, matrix } = STANDARD_GATES[gate.slice(0, -1)];
      const qubit = gate.slice(-1) as Qubit;
      if (Math.abs(rotation.angle) !== Math.PI) {
        // S, T and their inverses retain the signed phase of |1⟩.
        const theta = t * rotation.angle;
        const phase = complex(Math.cos(theta), Math.sin(theta));
        return qubit === "A" ? [a, b, mul(c, phase), mul(d, phase)] : [a, mul(b, phase), c, mul(d, phase)];
      }
      end = local(state, qubit, matrix);
    }
  }
  if (t === 1) return end;
  const phase = complex(Math.cos(Math.PI * t), Math.sin(Math.PI * t));
  const plus = scale(add(complex(1), phase), .5);
  const minus = scale(add(complex(1), scale(phase, -1)), .5);
  return state.map((v, j) => add(mul(plus, v), mul(minus, end[j]))) as PairState;
}

function populations(state: PairState): PairProbabilities {
  return state.map((v) => clamp(abs2(v))) as PairProbabilities;
}

// The rows are the bras of the positive and negative Y eigenstates.
const h = Math.SQRT1_2;
const Y_BASIS: Matrix2 = [
  [complex(h), complex(0, -h)],
  [complex(h), complex(0, h)],
];
const FROM_Y: Matrix2 = [
  [complex(h), complex(h)],
  [complex(0, h), complex(0, -h)],
];

function detector(state: PairState, qubit: Qubit, basis: Basis, inverse = false): PairState {
  if (basis === "Z") return state;
  if (basis === "X") return local(state, qubit, STANDARD_GATES.H.matrix);
  return local(state, qubit, inverse ? FROM_Y : Y_BASIS);
}

/** Merely changing the detector bases never performs a measurement. */
export function pairBasis(state: PairState, [a, b]: [Basis, Basis]) {
  const rotated = detector(detector(state, "A", a), "B", b);
  return { state: rotated, probabilities: populations(rotated) };
}

export function pairProbabilities(state: PairState, a: Basis, b: Basis): PairProbabilities {
  return pairBasis(state, [a, b]).probabilities;
}

// Prefer a common axis on ties. Keep the player's axes if they already
// distinguish the states just as well.
const detectorSettings: [Basis, Basis][] = [
  ["X", "X"], ["Y", "Y"], ["Z", "Z"],
  ["X", "Y"], ["Y", "X"], ["X", "Z"], ["Z", "X"], ["Y", "Z"], ["Z", "Y"],
];

// Among four outcomes, every event is a single outcome, a pair or the
// complement of one of these. Complements have the same absolute gap.
// These seven events therefore attain the total variation distance.
function detectorEvents([p, q, r, s]: PairProbabilities) {
  return [
    { event: "agree", probability: p + s },
    { event: "A", probability: p + q },
    { event: "B", probability: p + r },
    { event: 0, probability: p }, { event: 1, probability: q },
    { event: 2, probability: r }, { event: 3, probability: s },
  ] as const;
}

/** Compare predicted counts without sampling or collapsing either state. */
export function compareDetectors(state: PairState, target: PairState, bases: [Basis, Basis]) {
  const tolerance = 1e-10;
  const current = pairProbabilities(state, ...bases);
  const goal = pairProbabilities(target, ...bases);
  const events = detectorEvents(current);
  const goals = detectorEvents(goal);
  let difference = null;
  let largest = 0;
  for (const [i, { event, probability }] of events.entries()) {
    const gap = Math.abs(probability - goals[i].probability);
    if (gap > largest + tolerance) {
      largest = gap;
      difference = { event, current: probability, goal: goals[i].probability };
    }
  }

  let suggestion = null;
  for (const setting of detectorSettings) {
    if (setting[0] === bases[0] && setting[1] === bases[1]) continue;
    const here = pairProbabilities(state, ...setting);
    const there = pairProbabilities(target, ...setting);
    const gap = here.reduce((sum, p, i) => sum + Math.abs(p - there[i]), 0) / 2;
    if (gap > largest + tolerance) {
      largest = gap;
      suggestion = setting;
    }
  }
  return { current, goal, difference, suggestion };
}

/** Project one wire onto an eigenstate of the selected Pauli operator.
 * Outcome 0 is the +1 eigenstate. The returned state is back in Z coordinates. */
export function measurePair(state: PairState, qubit: Qubit, basis: Basis = "Z", random = Math.random) {
  const rotated = detector(state, qubit, basis);
  const mask = qubit === "A" ? 2 : 1;
  const weights = [0, 0];
  rotated.forEach((v, j) => { weights[j & mask ? 1 : 0] += abs2(v); });
  const total = weights[0] + weights[1];
  const sample = random();
  if (!(sample >= 0 && sample < 1)) throw new RangeError("Measurement draws must lie in [0, 1).");
  const outcome: 0 | 1 = sample < weights[0] / total ? 0 : 1;
  const norm = Math.sqrt(weights[outcome]);
  const projected = rotated.map((v, j) => (j & mask) === outcome * mask ? scale(v, 1 / norm) : complex(0)) as PairState;
  return {
    outcome, probability: weights[outcome] / total,
    state: detector(projected, qubit, basis, true),
  };
}

export function pairFidelity(state: PairState, target: PairState): number {
  const overlap = state.reduce((sum, v, j) => add(sum, inner(target[j], v)), complex(0));
  return clamp(abs2(overlap));
}

export function pairFrame(state: PairState, target: PairState | null = null): PairFrame {
  const [aa, ab, ba, bb] = state;
  const probabilities = populations(state);
  const [p, q, r, s] = probabilities;
  // Trace out the other wire. No normalization of the local Bloch vectors.
  const offA = add(inner(aa, ba), inner(ab, bb));
  const offB = add(inner(aa, ab), inner(ba, bb));
  const even = 2 * inner(aa, bb).re;
  const odd = 2 * inner(ab, ba).re;
  const determinant = add(mul(aa, bb), scale(mul(ab, ba), -1));
  const concurrence = clamp(2 * Math.sqrt(abs2(determinant)));
  return {
    state, probabilities,
    a: [2 * offA.re, 2 * offA.im, p + q - r - s],
    b: [2 * offB.re, 2 * offB.im, p + r - q - s],
    correlations: [even + odd, odd - even, p + s - q - r],
    concurrence, purity: 1 - concurrence ** 2 / 2,
    score: target ? pairFidelity(state, target) : null,
    axisA: null, axisB: null, gateIndex: -1, gateProgress: 0, time: 0,
  };
}

function localAxis(gate: PairGate, qubit: Qubit): Vec3 | null {
  const info = pairGateInfo(gate);
  if (info.qubits.length !== 1 || info.qubits[0] !== qubit) return null;
  const { angle, axis } = STANDARD_GATES[gate.slice(0, -1)].rotation;
  return axis.map((component) => Math.sign(angle) * component) as Vec3;
}

export function simulatePair(puzzle: PairPuzzle, gates: PairGate[]): PairRun {
  const { initial, target } = puzzle;
  const operations = [...gates];
  const states = [initial];
  const times = [0];
  let duration = 0;
  for (const gate of operations) {
    duration += pairGateInfo(gate).duration;
    times.push(duration);
    states.push(applyPairGate(states[states.length - 1], gate));
  }
  const boundaries = duration ? times.map((time) => time / duration) : [0];
  function at(normalizedTime: number): PairFrame {
    if (!operations.length) return pairFrame(initial, target);
    const t = clamp(normalizedTime);
    const time = t * duration;
    let gateIndex = 0;
    while (gateIndex + 1 < operations.length && t >= boundaries[gateIndex + 1]) gateIndex++;
    const gate = operations[gateIndex];
    const gateProgress = clamp((time - times[gateIndex]) / (times[gateIndex + 1] - times[gateIndex]));
    const state = t === 1 ? states[operations.length] : applyPairGate(states[gateIndex], gate, gateProgress);
    return {
      ...pairFrame(state, target), gateIndex, gateProgress, time,
      axisA: localAxis(gate, "A"), axisB: localAxis(gate, "B"),
    };
  }
  const final = at(1);
  let constraint = null;
  if (operations.length > puzzle.gateLimit) constraint = `Use at most ${puzzle.gateLimit} gates.`;
  else if (operations.some((gate) => !puzzle.allowedGates.includes(gate))) constraint = "Use the available gates.";
  const solved = constraint === null && final.score !== null && final.score >= pairThreshold;
  return { duration, boundaries, at, final, solved, constraint };
}
