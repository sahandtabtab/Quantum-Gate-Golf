export type Complex = {
  re: number;
  im: number;
};

export type QubitState = [Complex, Complex];
export type Matrix2 = [[Complex, Complex], [Complex, Complex]];
export type Vec3 = [number, number, number];

export type GateRotation = {
  axis: Vec3;
  angle: number;
};

export type Gate = {
  name: string;
  symbol: string;
  matrix: Matrix2;
  description: string;
  rotation: GateRotation;
};

export type PuzzleCase = {
  label: string;
  startLabel: string;
  targetLabel: string;
  startState: QubitState;
  targetState: QubitState;
};

export type Puzzle = {
  id: string;
  title: string;
  targetState: QubitState;
  gateLimit: number;
  solution: string[];
  allowedGates?: string[];
  gateSetLabel?: string;
  kind?: "target" | "gate-design" | "sandbox";
  robust?: boolean;
  defaultErrorEpsilon?: number;
  successThreshold?: number;
  mission?: string;
  cases?: PuzzleCase[];
  targetOperation?: string[];
};

export type PuzzleCaseResult = PuzzleCase & {
  finalState: QubitState;
  finalBloch: Vec3;
  targetBloch: Vec3;
  fidelity: number;
  angularErrorDegrees: number;
};

export type PuzzleResult = {
  finalState: QubitState;
  finalBloch: Vec3;
  targetBloch: Vec3;
  fidelity: number;
  angularErrorDegrees: number;
  score: number;
  gateFidelity: number;
  cases: PuzzleCaseResult[];
};

export type FidelityExpansion = {
  constant: number;
  linear: number;
  quadratic: number;
  /** Coefficient of |ε| when the trace overlap crosses zero. */
  absoluteLinear?: number;
};

const CUSTOM_ROTATION_PREFIX = "ROT:";
const EPSILON = 1e-12;
const SQRT_HALF = 1 / Math.sqrt(2);

export const INITIAL_STATE: QubitState = [c(1), c(0)];

export const STANDARD_GATES: Record<string, Gate> = {
  I: gate("I", "I", [[c(1), c(0)], [c(0), c(1)]], "Identity", [0, 0, 1], 0),
  X: gate("X", "X", [[c(0), c(1)], [c(1), c(0)]], "Bit flip", [1, 0, 0], Math.PI),
  Y: gate("Y", "Y", [[c(0), c(0, -1)], [c(0, 1), c(0)]], "Bit-and-phase flip", [0, 1, 0], Math.PI),
  Z: gate("Z", "Z", [[c(1), c(0)], [c(0), c(-1)]], "Phase flip", [0, 0, 1], Math.PI),
  H: gate(
    "H",
    "H",
    [
      [c(SQRT_HALF), c(SQRT_HALF)],
      [c(SQRT_HALF), c(-SQRT_HALF)],
    ],
    "Hadamard",
    [SQRT_HALF, 0, SQRT_HALF],
    Math.PI,
  ),
  S: gate("S", "S", [[c(1), c(0)], [c(0), c(0, 1)]], "Quarter phase", [0, 0, 1], Math.PI / 2),
  SDG: gate("SDG", "S\u207b\u00b9", [[c(1), c(0)], [c(0), c(0, -1)]], "Inverse S", [0, 0, 1], -Math.PI / 2),
  T: gate("T", "T", [[c(1), c(0)], [c(0), phase(Math.PI / 4)]], "Eighth phase", [0, 0, 1], Math.PI / 4),
  TDG: gate("TDG", "T\u207b\u00b9", [[c(1), c(0)], [c(0), phase(-Math.PI / 4)]], "Inverse T", [0, 0, 1], -Math.PI / 4),
  X45: pulseGate("X45", "(\u03c0/4)_x", 0, Math.PI / 4, "x-axis \u03c0/4 pulse"),
  Y45: pulseGate("Y45", "(\u03c0/4)_y", 90, Math.PI / 4, "y-axis \u03c0/4 pulse"),
  X90: pulseGate("X90", "(\u03c0/2)_x", 0, Math.PI / 2, "x-axis \u03c0/2 pulse"),
  Y90: pulseGate("Y90", "(\u03c0/2)_y", 90, Math.PI / 2, "y-axis \u03c0/2 pulse"),
  XM90: pulseGate("XM90", "(\u03c0/2)_{-x}", 180, Math.PI / 2, "negative x-axis \u03c0/2 pulse"),
  YM90: pulseGate("YM90", "(\u03c0/2)_{-y}", 270, Math.PI / 2, "negative y-axis \u03c0/2 pulse"),
  X180: pulseGate("X180", "(\u03c0)_x", 0, Math.PI, "x-axis \u03c0 pulse"),
  Y180: pulseGate("Y180", "(\u03c0)_y", 90, Math.PI, "y-axis \u03c0 pulse"),
  P120_180: pulseGate("P120_180", "(\u03c0)_{120\u00b0}", 120, Math.PI, "\u03c0 pulse at 120\u00b0 phase"),
  XM180: pulseGate("XM180", "(\u03c0)_{-x}", 180, Math.PI, "negative x-axis \u03c0 pulse"),
  YM180: pulseGate("YM180", "(\u03c0)_{-y}", 270, Math.PI, "negative y-axis \u03c0 pulse"),
  XM360: pulseGate("XM360", "(2\u03c0)_{-x}", 180, 2 * Math.PI, "negative x-axis 2\u03c0 pulse"),
};

export function customRotationGateName(axis: Vec3, angleDegrees: number): string {
  const unitAxis = normalize3(axis);
  return `${CUSTOM_ROTATION_PREFIX}${unitAxis.map((component) => cleanNumber(component).toFixed(6)).join(",")},${cleanNumber(angleDegrees).toFixed(6)}`;
}

export function isCustomRotationGate(gateName: string): boolean {
  return gateName.startsWith(CUSTOM_ROTATION_PREFIX);
}

export function gateForName(gateName: string): Gate | null {
  if (isCustomRotationGate(gateName)) {
    return customRotationGateFromName(gateName);
  }

  return STANDARD_GATES[gateName.toUpperCase()] ?? null;
}

export function gateSymbolForName(gateName: string): string {
  return gateForName(gateName)?.symbol ?? gateName;
}

export function gateDescriptionForName(gateName: string): string {
  return gateForName(gateName)?.description ?? "Custom rotation";
}

const STATE_ZERO = INITIAL_STATE;
const STATE_PLUS_X = stateFromBloch(Math.PI / 2, 0);
const STATE_PLUS_Y = stateFromBloch(Math.PI / 2, Math.PI / 2);
export const PROBE_INPUTS = [STATE_ZERO, STATE_PLUS_X, STATE_PLUS_Y] as const;
const DESIGN_PROBES: Array<[label: string, startLabel: string, startState: QubitState]> = [
  ["+X probe", "|+x⟩", STATE_PLUS_X],
  ["+Y probe", "|+y⟩", STATE_PLUS_Y],
  ["North pole", "|0⟩", STATE_ZERO],
];

export const SANDBOX_PUZZLE: Puzzle = {
  id: "sandbox",
  title: "Sandbox",
  targetState: INITIAL_STATE,
  gateLimit: 32,
  solution: [],
  allowedGates: ["X", "Y", "Z", "H", "S", "T", "SDG", "TDG"],
  gateSetLabel: "All standard gates",
  kind: "sandbox",
  mission: "Experiment freely with gate sequences and watch the Bloch vector move.",
};

export const PUZZLES: Puzzle[] = [
  {
    id: "plus_x",
    title: "Find |+x\u27e9",
    targetState: stateFromBloch(Math.PI / 2, 0),
    gateLimit: 1,
    solution: ["H"],
    allowedGates: ["H", "X", "Z"],
    gateSetLabel: "Starter gates",
  },
  {
    id: "plus_y",
    title: "Find |+y\u27e9",
    targetState: stateFromBloch(Math.PI / 2, Math.PI / 2),
    gateLimit: 2,
    solution: ["H", "S"],
    allowedGates: ["H", "S", "SDG", "X", "Z"],
    gateSetLabel: "Small Clifford set",
  },
  {
    id: "minus_x",
    title: "Find |-x\u27e9",
    targetState: stateFromBloch(Math.PI / 2, Math.PI),
    gateLimit: 2,
    solution: ["H", "Z"],
    allowedGates: ["H", "X", "Y", "Z", "S"],
    gateSetLabel: "Clifford gates",
  },
  {
    id: "one",
    title: "Reach |1\u27e9",
    targetState: [c(0), c(1)],
    gateLimit: 1,
    solution: ["X"],
    allowedGates: ["X", "Y", "H", "Z"],
    gateSetLabel: "Bit-flip set",
  },
  {
    id: "magic_t",
    title: "Find \u03d5 = 45 deg",
    targetState: stateFromBloch(Math.PI / 2, Math.PI / 4),
    gateLimit: 2,
    solution: ["H", "T"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "Z"],
    gateSetLabel: "Clifford + T",
  },
  {
    id: "minus_y_inverse_s",
    title: "Find |-y\u27e9",
    targetState: stateFromBloch(Math.PI / 2, -Math.PI / 2),
    gateLimit: 2,
    solution: ["H", "SDG"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "Z"],
    gateSetLabel: "Phase gates",
  },
  {
    id: "minus_magic_t",
    title: "Find \u03d5 = -45 deg",
    targetState: stateFromBloch(Math.PI / 2, -Math.PI / 4),
    gateLimit: 2,
    solution: ["H", "TDG"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "Z"],
    gateSetLabel: "Clifford + T",
  },
  {
    id: "make_t_without_t",
    title: "Make 45 deg without T",
    targetState: stateFromBloch(Math.PI / 2, Math.PI / 4),
    gateLimit: 3,
    solution: ["H", "S", "TDG"],
    allowedGates: ["H", "S", "SDG", "TDG", "Z"],
    gateSetLabel: "No T gate",
  },
  {
    id: "make_tdg_without_tdg",
    title: "Make -45 deg without T\u207b\u00b9",
    targetState: stateFromBloch(Math.PI / 2, -Math.PI / 4),
    gateLimit: 3,
    solution: ["H", "SDG", "T"],
    allowedGates: ["H", "S", "SDG", "T", "Z"],
    gateSetLabel: "No T\u207b\u00b9 gate",
  },
  {
    id: "t_tilt_down",
    title: "Tilt with T",
    targetState: targetFromSequence(["H", "T", "H"]),
    gateLimit: 3,
    solution: ["H", "T", "H"],
    allowedGates: ["H", "T", "TDG", "S", "SDG"],
    gateSetLabel: "Hadamard + phases",
  },
  {
    id: "tdg_tilt_up",
    title: "Tilt with T\u207b\u00b9",
    targetState: targetFromSequence(["H", "TDG", "H"]),
    gateLimit: 3,
    solution: ["H", "TDG", "H"],
    allowedGates: ["H", "T", "TDG", "S", "SDG"],
    gateSetLabel: "Hadamard + phases",
  },
  {
    id: "clifford_t_weave",
    title: "Clifford + T circuit",
    targetState: targetFromSequence(["H", "T", "H", "S"]),
    gateLimit: 4,
    solution: ["H", "T", "H", "S"],
    allowedGates: ["H", "T", "TDG", "S", "SDG", "Z"],
    gateSetLabel: "Clifford + T phases",
  },
  {
    id: "inverse_weave",
    title: "Inverse phase circuit",
    targetState: targetFromSequence(["H", "TDG", "H", "SDG"]),
    gateLimit: 4,
    solution: ["H", "TDG", "H", "SDG"],
    allowedGates: ["H", "T", "TDG", "S", "SDG", "Z"],
    gateSetLabel: "Inverse phase gates",
  },
  {
    id: "full_toolbox_weave",
    title: "Phase toolbox circuit",
    targetState: targetFromSequence(["H", "T", "H", "S", "TDG"]),
    gateLimit: 5,
    solution: ["H", "T", "H", "S", "TDG"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "X", "Z"],
    gateSetLabel: "Phase toolbox",
  },
  {
    id: "phase_ladder",
    title: "Phase ladder",
    targetState: targetFromSequence(["H", "S", "TDG", "H", "T"]),
    gateLimit: 5,
    solution: ["H", "S", "TDG", "H", "T"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "X", "Z"],
    gateSetLabel: "Phase toolbox",
  },
  {
    id: "inverse_ladder",
    title: "Inverse ladder",
    targetState: targetFromSequence(["H", "SDG", "T", "H", "TDG"]),
    gateLimit: 5,
    solution: ["H", "SDG", "T", "H", "TDG"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "Y", "Z"],
    gateSetLabel: "Inverse phase toolbox",
  },
  {
    id: "double_weave",
    title: "Six-gate phase circuit",
    targetState: targetFromSequence(["H", "T", "H", "TDG", "S", "H"]),
    gateLimit: 6,
    solution: ["H", "T", "H", "TDG", "S", "H"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "X", "Z"],
    gateSetLabel: "Long phase circuit",
  },
  {
    id: "toolbox_finale",
    title: "Toolbox finale",
    targetState: targetFromSequence(["H", "T", "H", "S", "TDG", "H", "SDG"]),
    gateLimit: 7,
    solution: ["H", "T", "H", "S", "TDG", "H", "SDG"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "X", "Y", "Z"],
    gateSetLabel: "Full single-qubit toolbox",
  },
  {
    id: "design_x_no_x",
    title: "Design X gate",
    targetState: targetFromStateSequence(STATE_ZERO, ["X"]),
    gateLimit: 3,
    solution: ["H", "Z", "H"],
    allowedGates: ["H", "Z", "S", "SDG", "T", "TDG"],
    gateSetLabel: "No X gate",
    kind: "gate-design",
    mission: "Build one circuit that behaves like an X gate on every probe state.",
    targetOperation: ["X"],
    cases: operationCases(["X"], DESIGN_PROBES),
  },
  {
    id: "design_z_no_z",
    title: "Design Z gate",
    targetState: targetFromStateSequence(STATE_PLUS_X, ["Z"]),
    gateLimit: 3,
    solution: ["H", "X", "H"],
    allowedGates: ["H", "X", "S", "SDG", "T", "TDG"],
    gateSetLabel: "No Z gate",
    kind: "gate-design",
    mission: "Build one circuit that behaves like a Z gate on every probe state.",
    targetOperation: ["Z"],
    cases: operationCases(["Z"], DESIGN_PROBES),
  },
  {
    id: "design_sdg_from_tdg",
    title: "Design S⁻¹",
    targetState: targetFromStateSequence(STATE_PLUS_X, ["SDG"]),
    gateLimit: 2,
    solution: ["TDG", "TDG"],
    allowedGates: ["H", "T", "TDG", "Z"],
    gateSetLabel: "Inverse phase",
    kind: "gate-design",
    mission: "Synthesize S⁻¹ from smaller phase rotations and pass every probe.",
    targetOperation: ["SDG"],
    cases: operationCases(["SDG"], DESIGN_PROBES),
  },
  {
    id: "design_tdg_without_tdg",
    title: "Design T⁻¹",
    targetState: targetFromStateSequence(STATE_PLUS_X, ["TDG"]),
    gateLimit: 2,
    solution: ["SDG", "T"],
    allowedGates: ["H", "S", "SDG", "T", "Z"],
    gateSetLabel: "No T⁻¹ gate",
    kind: "gate-design",
    mission: "Build a T⁻¹ operation without using the T⁻¹ button.",
    targetOperation: ["TDG"],
    cases: operationCases(["TDG"], DESIGN_PROBES),
  },
  {
    id: "design_s_from_t",
    title: "Design S gate",
    targetState: targetFromStateSequence(STATE_PLUS_X, ["S"]),
    gateLimit: 2,
    solution: ["T", "T"],
    allowedGates: ["H", "T", "TDG", "X", "Z"],
    gateSetLabel: "No S gate",
    kind: "gate-design",
    mission: "Build the S phase gate using smaller T rotations, then pass every probe.",
    targetOperation: ["S"],
    cases: operationCases(["S"], DESIGN_PROBES),
  },
  {
    id: "design_t_from_inverse",
    title: "Design T gate",
    targetState: targetFromStateSequence(STATE_PLUS_X, ["T"]),
    gateLimit: 2,
    solution: ["S", "TDG"],
    allowedGates: ["H", "S", "SDG", "TDG", "X", "Z"],
    gateSetLabel: "No T gate",
    kind: "gate-design",
    mission: "Recover the T operation from a quarter phase and an inverse eighth phase.",
    targetOperation: ["T"],
    cases: operationCases(["T"], DESIGN_PROBES),
  },
  {
    id: "design_sqrt_x",
    title: "Design √X gate",
    targetState: targetFromStateSequence(STATE_ZERO, ["H", "S", "H"]),
    gateLimit: 3,
    solution: ["H", "S", "H"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "Z"],
    gateSetLabel: "Phase sandwich",
    kind: "gate-design",
    mission: "Turn a Z-axis phase rotation into a half X-axis flip by conjugating with H.",
    targetOperation: ["H", "S", "H"],
    cases: operationCases(["H", "S", "H"], DESIGN_PROBES),
  },
  {
    id: "design_inverse_sqrt_x",
    title: "Design √X⁻¹",
    targetState: targetFromStateSequence(STATE_ZERO, ["H", "SDG", "H"]),
    gateLimit: 3,
    solution: ["H", "SDG", "H"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "Z"],
    gateSetLabel: "Inverse sandwich",
    kind: "gate-design",
    mission: "Build the inverse half-turn around X using an inverse phase sandwich.",
    targetOperation: ["H", "SDG", "H"],
    cases: operationCases(["H", "SDG", "H"], DESIGN_PROBES),
  },
  {
    id: "design_clifford_t_mix",
    title: "Design Clifford+T mix",
    targetState: targetFromStateSequence(STATE_PLUS_X, ["H", "T", "S", "H"]),
    gateLimit: 4,
    solution: ["H", "T", "S", "H"],
    allowedGates: ["H", "S", "SDG", "T", "TDG", "X", "Z"],
    gateSetLabel: "Mixed axes",
    kind: "gate-design",
    mission: "Compose H, T, and S so every probe experiences the same mixed-axis operation.",
    targetOperation: ["H", "T", "S", "H"],
    cases: operationCases(["H", "T", "S", "H"], DESIGN_PROBES),
  },
  {
    id: "design_y_no_y",
    title: "Design Y gate",
    targetState: targetFromStateSequence(STATE_ZERO, ["Y"]),
    gateLimit: 3,
    solution: ["S", "X", "SDG"],
    allowedGates: ["H", "X", "S", "SDG", "T", "TDG"],
    gateSetLabel: "No Y gate",
    kind: "gate-design",
    mission: "Assemble a Y gate from phase shifts and a bit flip, then pass every probe.",
    targetOperation: ["Y"],
    cases: operationCases(["Y"], DESIGN_PROBES),
  },
  {
    id: "robust_bit_flip",
    title: "Robust bit flip",
    targetState: [c(0), c(1)],
    gateLimit: 3,
    solution: ["Y90", "X180", "Y90"],
    allowedGates: ["X90", "Y90", "XM90", "YM90", "X180", "Y180"],
    gateSetLabel: "Half-pulse toolbox",
    robust: true,
    defaultErrorEpsilon: 0.05,
    successThreshold: 0.998,
    mission: "Move |0\u27e9 to |1\u27e9 with a composite bit-flip pulse.",
  },
  {
    id: "robust_tipping_pulse",
    title: "Robust tipping pulse",
    targetState: STATE_PLUS_X,
    gateLimit: 4,
    solution: ["X45", "Y90", "XM90", "Y45"],
    allowedGates: ["X45", "Y45", "X90", "Y90", "XM90", "YM90", "X180", "Y180"],
    gateSetLabel: "Quarter and half pulses",
    robust: true,
    defaultErrorEpsilon: 0.05,
    successThreshold: 0.998,
    mission: "Tip |0\u27e9 to |+x\u27e9 with a composite pulse.",
  },
  {
    id: "robust_x_gate",
    title: "Robust X gate",
    targetState: targetFromStateSequence(STATE_ZERO, ["X"]),
    gateLimit: 6,
    solution: ["X90", "Y90", "X90", "YM90", "X90", "Y90"],
    allowedGates: ["X90", "Y90", "XM90", "YM90", "X180", "Y180"],
    gateSetLabel: "Half-pulse toolbox",
    kind: "gate-design",
    robust: true,
    defaultErrorEpsilon: 0.05,
    successThreshold: 0.998,
    mission: "Build a robust X unitary from half-pulses.",
    targetOperation: ["X"],
    cases: operationCases(["X"], DESIGN_PROBES),
  },
];

export function sequenceStates(
  sequence: string[],
  initialState: QubitState = INITIAL_STATE,
  overrotationEpsilon = 0,
): QubitState[] {
  let state = normalize(initialState);
  const states = [state];

  for (const gateName of sequence) {
    const selectedGate = gateForName(gateName);
    if (!selectedGate) {
      throw new Error(`Unknown gate: ${gateName}`);
    }
    state = applyGate(state, selectedGate, overrotationEpsilon);
    states.push(state);
  }

  return states;
}

export function puzzleCases(puzzle: Puzzle): PuzzleCase[] {
  if (puzzle.cases?.length) {
    return puzzle.cases;
  }

  return [
    {
      label: "Target",
      startLabel: "|0⟩",
      targetLabel: puzzle.title,
      startState: INITIAL_STATE,
      targetState: puzzle.targetState,
    },
  ];
}

export function applyGate(state: QubitState, selectedGate: Gate, overrotationEpsilon = 0): QubitState {
  return applyMatrix(state, matrixForGate(selectedGate, overrotationEpsilon));
}

export function applyMatrix(state: QubitState, matrix: Matrix2): QubitState {
  const [a, b] = state;
  const [[m00, m01], [m10, m11]] = matrix;
  return normalize([
    clean(cAdd(cMul(m00, a), cMul(m01, b))),
    clean(cAdd(cMul(m10, a), cMul(m11, b))),
  ]);
}

export function blochVector(state: QubitState): Vec3 {
  const [a, b] = normalize(state);
  const product = cMul(cConj(a), b);
  return [
    clamp(2 * product.re, -1, 1),
    clamp(2 * product.im, -1, 1),
    clamp(cAbs2(a) - cAbs2(b), -1, 1),
  ];
}

const PAULI_COMPONENT = { X: 0, Y: 1, Z: 2 } as const;
export type PauliBasis = keyof typeof PAULI_COMPONENT;

// Born probability of the +1 outcome for a Pauli measurement.
export function plusProbability(vector: Vec3, basis: PauliBasis): number {
  const p = (1 + vector[PAULI_COMPONENT[basis]]) / 2;
  // Remove roundoff at the poles so an eigenstate always measures identically.
  return p <= Number.EPSILON ? 0 : p >= 1 - Number.EPSILON ? 1 : p;
}

export function measureQubit(vector: Vec3, basis: PauliBasis, random = Math.random) {
  const p = plusProbability(vector, basis);
  const draw = random();
  if (!(draw >= 0 && draw < 1)) throw new RangeError("Measurement draws must lie in [0, 1).");
  const plus = draw < p;
  // A projection jumps to a pole of the detector axis. There is no gate arc.
  const projected: Vec3 = [0, 0, 0];
  projected[PAULI_COMPONENT[basis]] = plus ? 1 : -1;
  return { basis, plus, probability: plus ? p : 1 - p, vector: projected };
}

export function stateFromBloch(theta: number, phi: number): QubitState {
  return normalize([c(Math.cos(theta / 2)), cMul(phase(phi), c(Math.sin(theta / 2)))]);
}

function targetFromSequence(sequence: string[]): QubitState {
  const states = sequenceStates(sequence);
  return states[states.length - 1] ?? INITIAL_STATE;
}

function targetFromStateSequence(initialState: QubitState, sequence: string[]): QubitState {
  const states = sequenceStates(sequence, initialState);
  return states[states.length - 1] ?? initialState;
}

export function sequenceMatrix(sequence: string[], overrotationEpsilon = 0): Matrix2 {
  let matrix = identityMatrix();

  for (const gateName of sequence) {
    const selectedGate = gateForName(gateName);
    if (!selectedGate) {
      throw new Error(`Unknown gate: ${gateName}`);
    }
    matrix = matrixMultiply(matrixForGate(selectedGate, overrotationEpsilon), matrix);
  }

  return matrix;
}

export function gateFidelityForSequence(
  sequence: string[],
  targetOperation: string[] = [],
  overrotationEpsilon = 0,
): number {
  return gateFidelity(sequenceMatrix(sequence, overrotationEpsilon), sequenceMatrix(targetOperation));
}

export function gateFidelity(implemented: Matrix2, target: Matrix2) {
  const overlap = matrixTrace(matrixMultiply(matrixDagger(target), implemented));
  return clamp(cAbs(overlap) / 2, 0, 1);
}

export type FidelityPoint = { step: number; fidelity: number };

// Scored shots have either one state target or one operation target. Use
// the same overlaps as RUN, including for a focused unitary probe.
export function fidelityTrace(puzzle: Puzzle, gates: string[], epsilon: number) {
  const target = puzzle.kind === "gate-design" ? sequenceMatrix(puzzle.targetOperation ?? puzzle.solution) : null;
  const { startState, targetState } = puzzleCases(puzzle)[0];
  const match = (matrix: Matrix2) => target ? gateFidelity(matrix, target) : fidelity(applyMatrix(startState, matrix), targetState);
  const power = (value: number) => target ? value * value : value;
  let prefix = identityMatrix();
  const points: FidelityPoint[] = [{ step: 0, fidelity: match(prefix) }];
  let peak = points[0];
  for (const [i, name] of gates.entries()) {
    const { axis, angle } = gateRotation(name);
    const sweep = angle * (puzzle.robust ? 1 + epsilon : 1);
    const turn = (radians: number) => matrixMultiply(rotationMatrix(axis, radians), prefix);

    // State fidelity (or the square of trace fidelity) along a turn is
    // a + b cos(θ) + c sin(θ). Three evaluations locate its extrema, even
    // between slider ticks. Include minima too, where |Tr| can have a cusp.
    const start = power(points.at(-1)!.fidelity);
    const opposite = power(match(turn(Math.PI)));
    const b = (start - opposite) / 2;
    const c = power(match(turn(Math.sign(sweep) * Math.PI / 2))) - (start + opposite) / 2;
    const fractions = Array.from({ length: 32 }, (_, j) => (j + 1) / 32);
    if (sweep && Math.hypot(b, c) > EPSILON) {
      const first = (Math.atan2(c, b) + Math.PI) % Math.PI;
      // One revolution contains both extrema. Repeated turns tie the first.
      for (const theta of [first, first + Math.PI]) {
        const fraction = theta / Math.abs(sweep);
        if (fraction > EPSILON && fraction < 1 && !fractions.some(t => Math.abs(t - fraction) < EPSILON)) {
          fractions.push(fraction);
        }
      }
      fractions.sort((a, b) => a - b);
    }
    for (const fraction of fractions) {
      const point = { step: i + fraction, fidelity: match(turn(sweep * fraction)) };
      points.push(point);
      if (point.fidelity > peak.fidelity + EPSILON) peak = point;
    }
    prefix = turn(sweep);
  }
  return { points, peak };
}

// A pin is another physical circuit. Both paths experience the same pulse
// error, whereas the campaign always scores against an ideal target.
export function compareCircuits(sequence: string[], pinned: string[], epsilon = 0) {
  const run = sequenceMatrix(sequence, epsilon);
  const pin = sequenceMatrix(pinned, epsilon);
  return {
    gateMatch: gateFidelity(run, pin),
    probe(input: QubitState) {
      const current = applyMatrix(input, run);
      const reference = applyMatrix(input, pin);
      return { current, reference, stateMatch: fidelity(current, reference) };
    },
  };
}

export function unitarySpecForPuzzle(puzzle: Puzzle): string | null {
  return puzzle.kind === "gate-design" ? formatUnitarySpecForSequence(puzzle.targetOperation ?? puzzle.solution) : null;
}

export function formatUnitarySpecForSequence(sequence: string[]): string {
  const { axis, angleDegrees } = unitaryAxisAngle(sequenceMatrix(sequence));
  return `axis n = (${formatSigned(axis[0])}, ${formatSigned(axis[1])}, ${formatSigned(axis[2])}), angle \u03b8 = ${angleDegrees.toFixed(1)} deg`;
}

// Label the physical direction, independent of global phase and of the
// particular circuit used to define the target.
export function directionLabel(state: QubitState): string {
  const [x, y, z] = blochVector(state);
  const poles = ["|+x⟩", "|−x⟩", "|+y⟩", "|−y⟩", "|0⟩", "|1⟩"];
  const pole = [x, -x, y, -y, z, -z].findIndex(v => v > 1 - EPSILON);
  if (pole >= 0) return poles[pole];
  return "(" + [x, y, z].map(v => Number(v.toFixed(2))).join(", ") + ")";
}

function operationCases(
  operation: string[],
  probes: Array<[label: string, startLabel: string, startState: QubitState]>,
): PuzzleCase[] {
  return probes.map(([label, startLabel, startState]) => {
    const targetState = targetFromStateSequence(startState, operation);
    return { label, startLabel, startState, targetState, targetLabel: directionLabel(targetState) };
  });
}

export function fidelity(state: QubitState, target: QubitState): number {
  const [a, b] = normalize(state);
  const [ta, tb] = normalize(target);
  const overlap = cAdd(cMul(cConj(ta), a), cMul(cConj(tb), b));
  return clamp(cAbs2(overlap), 0, 1);
}

export function angularErrorDegrees(state: QubitState, target: QubitState): number {
  const stateVector = blochVector(state);
  const targetVector = blochVector(target);
  const dotProduct = clamp(dot(stateVector, targetVector), -1, 1);
  return (Math.acos(dotProduct) * 180) / Math.PI;
}

export function evaluatePuzzle(puzzle: Puzzle, sequence: string[], overrotationEpsilon = 0): PuzzleResult {
  const effectiveOverrotation = puzzle.robust ? overrotationEpsilon : 0;
  const caseResults = puzzleCases(puzzle).map((puzzleCase) => evaluatePuzzleCase(puzzleCase, sequence, effectiveOverrotation));
  const primaryCase = caseResults[0];
  const stateAccuracy = Math.min(...caseResults.map((item) => item.fidelity));
  const gateFidelity = puzzle.kind === "gate-design"
    ? gateFidelityForSequence(sequence, puzzle.targetOperation ?? puzzle.solution, effectiveOverrotation)
    : stateAccuracy;
  const accuracy = puzzle.kind === "gate-design" ? gateFidelity : stateAccuracy;
  const gateCount = sequence.length;
  const solved = isPuzzleSolved(puzzle, accuracy, gateCount);

  const accuracyPoints = Math.round(1000 * accuracy);
  const solvedBonus = solved ? 200 : 0;
  const remainingGateBonus = solved ? Math.max(0, puzzle.gateLimit - gateCount) * 75 : 0;
  const overLimitPenalty = Math.max(0, gateCount - puzzle.gateLimit) * 250;

  return {
    finalState: primaryCase.finalState,
    finalBloch: primaryCase.finalBloch,
    targetBloch: primaryCase.targetBloch,
    fidelity: accuracy,
    angularErrorDegrees: Math.max(...caseResults.map((item) => item.angularErrorDegrees)),
    score: Math.max(0, accuracyPoints + solvedBonus + remainingGateBonus - overLimitPenalty),
    gateFidelity,
    cases: caseResults,
  };
}

export function fidelityExpansionForSequence(puzzle: Puzzle, sequence: string[], step = 0.001): FidelityExpansion {
  const f0 = evaluatePuzzle(puzzle, sequence, 0).fidelity;
  if (puzzle.robust && puzzle.kind === "gate-design" && f0 < EPSILON) {
    // F = |Tr(V†U)/2| has a cusp at a simple zero of the complex overlap.
    // Centered second differences there would grow like 1 / step.
    const slope = overlapSlope(sequence, puzzle.targetOperation ?? puzzle.solution);
    if (slope > EPSILON) return { constant: 0, absoluteLinear: slope, linear: 0, quadratic: 0 };
  }
  const fPlus = evaluatePuzzle(puzzle, sequence, step).fidelity;
  const fMinus = evaluatePuzzle(puzzle, sequence, -step).fidelity;

  return {
    constant: f0,
    linear: (fPlus - fMinus) / (2 * step),
    quadratic: (fPlus - 2 * f0 + fMinus) / (2 * step * step),
  };
}

function overlapSlope(sequence: string[], target: string[]): number {
  const adjoint = matrixDagger(sequenceMatrix(target));
  const pulses = sequence.map(gateRotation);
  let derivative = c(0);
  // Product rule. Differentiating R((1+ε)θ) at zero gives (θ/2) R(θ+π).
  for (const [i, pulse] of pulses.entries()) {
    let term = identityMatrix();
    for (const [j, { axis, angle }] of pulses.entries()) {
      term = matrixMultiply(rotationMatrix(axis, angle + (i === j ? Math.PI : 0)), term);
    }
    const trace = matrixTrace(matrixMultiply(adjoint, term));
    derivative = cAdd(derivative, cScale(trace, pulse.angle / 4));
  }
  return cAbs(derivative);
}

export function isPuzzleSolved(puzzle: Puzzle, fidelityValue: number, gateCount: number): boolean {
  const usesFullComposite = !puzzle.robust || gateCount === puzzle.gateLimit;
  return fidelityValue >= (puzzle.successThreshold ?? 0.999) && usesFullComposite;
}

function evaluatePuzzleCase(puzzleCase: PuzzleCase, sequence: string[], overrotationEpsilon = 0): PuzzleCaseResult {
  const states = sequenceStates(sequence, puzzleCase.startState, overrotationEpsilon);
  const finalState = states[states.length - 1];
  return {
    ...puzzleCase,
    finalState,
    finalBloch: blochVector(finalState),
    targetBloch: blochVector(puzzleCase.targetState),
    fidelity: fidelity(finalState, puzzleCase.targetState),
    angularErrorDegrees: angularErrorDegrees(finalState, puzzleCase.targetState),
  };
}

export function gateRotation(gateName: string): GateRotation {
  const selectedGate = gateForName(gateName);
  if (!selectedGate) {
    throw new Error(`Unknown gate: ${gateName}`);
  }
  return selectedGate.rotation;
}

export function rotateBlochVector(vector: Vec3, rotation: GateRotation, amount = 1): Vec3 {
  const axis = normalize3(rotation.axis);
  const angle = rotation.angle * amount;
  const cosAngle = Math.cos(angle);
  const sinAngle = Math.sin(angle);
  const axisDotVector = dot(axis, vector);
  return normalize3([
    vector[0] * cosAngle + cross(axis, vector)[0] * sinAngle + axis[0] * axisDotVector * (1 - cosAngle),
    vector[1] * cosAngle + cross(axis, vector)[1] * sinAngle + axis[1] * axisDotVector * (1 - cosAngle),
    vector[2] * cosAngle + cross(axis, vector)[2] * sinAngle + axis[2] * axisDotVector * (1 - cosAngle),
  ]);
}

export function slerpUnit(start: Vec3, end: Vec3, amount: number): Vec3 {
  const dotProduct = clamp(dot(start, end), -1, 1);

  if (dotProduct > 0.9995) {
    return normalize3([
      start[0] + amount * (end[0] - start[0]),
      start[1] + amount * (end[1] - start[1]),
      start[2] + amount * (end[2] - start[2]),
    ]);
  }

  if (dotProduct < -0.9995) {
    const perpendicular = perpendicularUnit(start);
    return normalize3([
      start[0] * Math.cos(Math.PI * amount) + perpendicular[0] * Math.sin(Math.PI * amount),
      start[1] * Math.cos(Math.PI * amount) + perpendicular[1] * Math.sin(Math.PI * amount),
      start[2] * Math.cos(Math.PI * amount) + perpendicular[2] * Math.sin(Math.PI * amount),
    ]);
  }

  const theta = Math.acos(dotProduct);
  const scaleStart = Math.sin((1 - amount) * theta) / Math.sin(theta);
  const scaleEnd = Math.sin(amount * theta) / Math.sin(theta);
  return [
    scaleStart * start[0] + scaleEnd * end[0],
    scaleStart * start[1] + scaleEnd * end[1],
    scaleStart * start[2] + scaleEnd * end[2],
  ];
}

export function smoothstep(amount: number): number {
  return amount * amount * (3 - 2 * amount);
}

export function formatState(state: QubitState): string {
  const [a, b] = state;
  return `|\u03c8\u27e9 = (${formatComplex(a)})|0\u27e9 + (${formatComplex(b)})|1\u27e9`;
}

export function formatVec3(vector: Vec3): string {
  return `(${formatSigned(vector[0])}, ${formatSigned(vector[1])}, ${formatSigned(vector[2])})`;
}

export function formatAngles(vector: Vec3): string {
  const [x, y, z] = vector;
  const theta = (Math.acos(clamp(z, -1, 1)) * 180) / Math.PI;
  let phi = (Math.atan2(y, x) * 180) / Math.PI;
  if (Math.abs(x) < EPSILON && Math.abs(y) < EPSILON) {
    phi = 0;
  } else if (phi < 0) {
    phi += 360;
  }
  return `(\u03b8, \u03d5) = (${theta.toFixed(2)} deg, ${phi.toFixed(2)} deg)`;
}

function normalize(state: QubitState): QubitState {
  const norm = Math.sqrt(cAbs2(state[0]) + cAbs2(state[1]));
  if (norm < EPSILON) {
    throw new Error("Cannot normalize the zero vector.");
  }
  return [cScale(state[0], 1 / norm), cScale(state[1], 1 / norm)];
}

function c(re: number, im = 0): Complex {
  return { re, im };
}

function gate(name: string, symbol: string, matrix: Matrix2, description: string, axis: Vec3, angle: number): Gate {
  return { name, symbol, matrix, description, rotation: { axis: normalize3(axis), angle } };
}

function pulseGate(name: string, symbol: string, phaseDegrees: number, angle: number, description: string): Gate {
  const axis = axisFromPhaseDegrees(phaseDegrees);
  return gate(name, symbol, rotationMatrix(axis, angle), description, axis, angle);
}

function customRotationGateFromName(gateName: string): Gate | null {
  const rawParts = gateName.slice(CUSTOM_ROTATION_PREFIX.length).split(",");
  if (rawParts.length !== 4) {
    return null;
  }

  const [axisX, axisY, axisZ, angleDegrees] = rawParts.map(Number);
  if (![axisX, axisY, axisZ, angleDegrees].every(Number.isFinite)) {
    return null;
  }

  const axis = normalize3([axisX, axisY, axisZ]);
  const angle = (angleDegrees * Math.PI) / 180;
  return gate(
    gateName,
    `R_n(${formatCompactDegrees(angleDegrees)}\u00b0)`,
    rotationMatrix(axis, angle),
    `${formatCompactDegrees(angleDegrees)} deg rotation about n = (${formatSigned(axis[0])}, ${formatSigned(axis[1])}, ${formatSigned(axis[2])})`,
    axis,
    angle,
  );
}

function formatCompactDegrees(value: number): string {
  const cleaned = cleanNumber(value);
  return Number.isInteger(cleaned) ? String(cleaned) : cleaned.toFixed(1);
}

function matrixForGate(selectedGate: Gate, overrotationEpsilon: number): Matrix2 {
  if (Math.abs(overrotationEpsilon) < EPSILON) {
    return selectedGate.matrix;
  }

  return rotationMatrix(selectedGate.rotation.axis, selectedGate.rotation.angle * (1 + overrotationEpsilon));
}

function rotationMatrix(axis: Vec3, angle: number): Matrix2 {
  const [x, y, z] = normalize3(axis);
  const cosHalf = Math.cos(angle / 2);
  const sinHalf = Math.sin(angle / 2);
  return [
    [c(cosHalf, -sinHalf * z), c(-sinHalf * y, -sinHalf * x)],
    [c(sinHalf * y, -sinHalf * x), c(cosHalf, sinHalf * z)],
  ];
}

function axisFromPhaseDegrees(phaseDegrees: number): Vec3 {
  const phaseRadians = (phaseDegrees * Math.PI) / 180;
  return [Math.cos(phaseRadians), Math.sin(phaseRadians), 0];
}

function phase(angle: number): Complex {
  return c(Math.cos(angle), Math.sin(angle));
}

function identityMatrix(): Matrix2 {
  return [[c(1), c(0)], [c(0), c(1)]];
}

function matrixMultiply(left: Matrix2, right: Matrix2): Matrix2 {
  return [
    [
      cAdd(cMul(left[0][0], right[0][0]), cMul(left[0][1], right[1][0])),
      cAdd(cMul(left[0][0], right[0][1]), cMul(left[0][1], right[1][1])),
    ],
    [
      cAdd(cMul(left[1][0], right[0][0]), cMul(left[1][1], right[1][0])),
      cAdd(cMul(left[1][0], right[0][1]), cMul(left[1][1], right[1][1])),
    ],
  ];
}

function matrixDagger(matrix: Matrix2): Matrix2 {
  return [
    [cConj(matrix[0][0]), cConj(matrix[1][0])],
    [cConj(matrix[0][1]), cConj(matrix[1][1])],
  ];
}

function matrixTrace(matrix: Matrix2): Complex {
  return cAdd(matrix[0][0], matrix[1][1]);
}

function matrixScale(matrix: Matrix2, scalar: Complex): Matrix2 {
  return [
    [cMul(scalar, matrix[0][0]), cMul(scalar, matrix[0][1])],
    [cMul(scalar, matrix[1][0]), cMul(scalar, matrix[1][1])],
  ];
}

function matrixDeterminant(matrix: Matrix2): Complex {
  return cSub(cMul(matrix[0][0], matrix[1][1]), cMul(matrix[0][1], matrix[1][0]));
}

export function unitaryAxisAngle(matrix: Matrix2): { axis: Vec3; angleDegrees: number } {
  const determinant = matrixDeterminant(matrix);
  const determinantPhase = Math.atan2(determinant.im, determinant.re);
  const suMatrix = matrixScale(matrix, phase(-determinantPhase / 2));
  const cosHalf = clamp(cleanNumber(suMatrix[0][0].re), -1, 1);
  let angle = 2 * Math.acos(cosHalf);
  const sinHalf = Math.sin(angle / 2);
  let axis: Vec3 = [0, 0, 1];

  if (Math.abs(sinHalf) > EPSILON * 1000) {
    axis = normalize3([
      cleanNumber(-suMatrix[0][1].im / sinHalf),
      cleanNumber(-suMatrix[0][1].re / sinHalf),
      cleanNumber(-suMatrix[0][0].im / sinHalf),
    ]);
  }

  if (angle > Math.PI + EPSILON) {
    angle = 2 * Math.PI - angle;
    axis = [-axis[0], -axis[1], -axis[2]];
  }

  return { axis: [cleanNumber(axis[0]), cleanNumber(axis[1]), cleanNumber(axis[2])], angleDegrees: (angle * 180) / Math.PI };
}

function cAdd(a: Complex, b: Complex): Complex {
  return c(a.re + b.re, a.im + b.im);
}

function cSub(a: Complex, b: Complex): Complex {
  return c(a.re - b.re, a.im - b.im);
}

function cMul(a: Complex, b: Complex): Complex {
  return c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
}

function cScale(value: Complex, scalar: number): Complex {
  return c(value.re * scalar, value.im * scalar);
}

function cConj(value: Complex): Complex {
  return c(value.re, -value.im);
}

function cAbs2(value: Complex): number {
  return value.re * value.re + value.im * value.im;
}

function cAbs(value: Complex): number {
  return Math.sqrt(cAbs2(value));
}

function clean(value: Complex): Complex {
  return c(Math.abs(value.re) < EPSILON ? 0 : value.re, Math.abs(value.im) < EPSILON ? 0 : value.im);
}

function cleanNumber(value: number): number {
  return Math.abs(value) < EPSILON ? 0 : value;
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize3(vector: Vec3): Vec3 {
  const norm = Math.sqrt(dot(vector, vector));
  if (norm < EPSILON) {
    return [0, 0, 1];
  }
  return [vector[0] / norm, vector[1] / norm, vector[2] / norm];
}

function perpendicularUnit(vector: Vec3): Vec3 {
  const helper: Vec3 = Math.abs(vector[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  return normalize3(cross(vector, helper));
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function formatComplex(value: Complex): string {
  const real = Math.abs(value.re) < EPSILON ? 0 : value.re;
  const imag = Math.abs(value.im) < EPSILON ? 0 : value.im;
  const sign = imag >= 0 ? "+" : "-";
  return `${real.toFixed(2)}${sign}${Math.abs(imag).toFixed(2)}i`;
}

function formatSigned(value: number): string {
  const cleanValue = Math.abs(value) < EPSILON ? 0 : value;
  return `${cleanValue >= 0 ? "+" : ""}${cleanValue.toFixed(3)}`;
}
