import { expect, test } from "@playwright/test";
import {
  PAIR_PUZZLES, PAIR_SANDBOX, applyPairGate, compareDetectors, measurePair, pairBasis, pairFidelity, pairFrame,
  pairGateInfo, pairProbabilities, simulatePair, type Basis, type PairGate, type PairState,
} from "../src/pairs";
import { STANDARD_GATES, type Vec3 } from "../src/quantum";

const bases: Basis[] = ["X", "Y", "Z"];
const run = (...gates: PairGate[]) => simulatePair(PAIR_SANDBOX, gates);
const ket = (bit: number) => [0, 1, 2, 3].map((j) => ({ re: j === bit ? 1 : 0, im: 0 })) as PairState;
const bell = run("HA", "CNOT_AB").final.state;
const generic = run("HB", "TB", "HA", "CZ", "SDGA", "HB", "CNOT_BA").final.state;

function near(actual: number[], expected: number[]) {
  for (const [j, value] of expected.entries()) expect(actual[j]).toBeCloseTo(value, 11);
}

function sameState(actual: PairState, expected: PairState) {
  for (const [j, value] of expected.entries()) near([actual[j].re, actual[j].im], [value.re, value.im]);
}

test("every campaign target is normalized, nontrivial and reachable within the gate cap", () => {
  expect(new Set(PAIR_PUZZLES.map((puzzle) => puzzle.id)).size).toBe(12);
  for (const puzzle of PAIR_PUZZLES) {
    expect(puzzle.target, puzzle.id).not.toBeNull();
    expect(pairFidelity(puzzle.initial, puzzle.initial)).toBeCloseTo(1, 12);
    expect(pairFidelity(puzzle.target!, puzzle.target!)).toBeCloseTo(1, 12);
    expect(simulatePair(puzzle, []).solved, puzzle.id).toBe(false);
    const solution = simulatePair(puzzle, puzzle.solution);
    expect(solution.constraint, puzzle.id).toBeNull();
    expect(solution.final.score, puzzle.id).toBeCloseTo(1, 12);
    expect(solution.solved, puzzle.id).toBe(true);
    expect(solution.boundaries).toHaveLength(puzzle.solution.length + 1);
    expect(solution.final.gateProgress).toBe(1);
    expect(solution.final.gateIndex).toBe(puzzle.solution.length - 1);
  }
});

test("local gates reproduce the single-qubit complex matrices on the correct wire", () => {
  for (const gate of PAIR_SANDBOX.allowedGates) {
    const { qubits } = pairGateInfo(gate);
    if (qubits.length > 1) continue;
    const mask = qubits[0] === "A" ? 2 : 1;
    const matrix = STANDARD_GATES[gate.slice(0, -1)].matrix;
    for (const bit of [0, 1, 2, 3]) {
      const actual = applyPairGate(ket(bit), gate);
      const expected = ket(-1);
      expected[bit & ~mask] = matrix[0][bit & mask ? 1 : 0];
      expected[bit | mask] = matrix[1][bit & mask ? 1 : 0];
      sameState(actual, expected);
    }
  }
});

test("the controlled gates, exchange and joint sign follow the leading-A convention", () => {
  for (const bit of [0, 1, 2, 3]) {
    sameState(applyPairGate(ket(bit), "CNOT_AB"), ket([0, 1, 3, 2][bit]));
    sameState(applyPairGate(ket(bit), "CNOT_BA"), ket([0, 3, 2, 1][bit]));
    sameState(applyPairGate(ket(bit), "SWAP"), ket([0, 2, 1, 3][bit]));
    const signed = ket(bit);
    if (bit === 3) signed[3].re = -1;
    sameState(applyPairGate(ket(bit), "CZ"), signed);
  }
  const swap = applyPairGate(ket(1), "SWAP", .5);
  near([swap[1].re, swap[1].im, swap[2].re, swap[2].im], [.5, .5, .5, -.5]);
  expect(pairFrame(swap).concurrence).toBeCloseTo(1, 12);
});

test("every fractional gate is unitary and two successive fractions give the full complex operator", () => {
  for (const gate of PAIR_SANDBOX.allowedGates) {
    const partial = applyPairGate(generic, gate, .37);
    expect(pairFidelity(partial, partial), gate).toBeCloseTo(1, 12);
    sameState(applyPairGate(partial, gate, .63), applyPairGate(generic, gate));
    const x = applyPairGate(ket(1), gate, .37);
    const y = applyPairGate(ket(2), gate, .37);
    expect(pairFidelity(x, y), gate).toBeCloseTo(0, 12);
  }
});

test("inverse pulses trace the negative arc and retain the time weighting of each operation", () => {
  const timeline = run("HA", "SDGA", "TA", "CNOT_AB");
  expect(timeline.duration).toBe(2.75);
  expect(timeline.boundaries).toEqual([0, 1 / 2.75, 1.5 / 2.75, 1.75 / 2.75, 1]);
  const halfway = timeline.at(1.25 / 2.75);
  expect(halfway.gateIndex).toBe(1);
  expect(halfway.gateProgress).toBeCloseTo(.5, 12);
  near(halfway.a, [Math.SQRT1_2, -Math.SQRT1_2, 0]);
  near(halfway.axisA!, [0, 0, -1]);
  expect(halfway.axisB).toBeNull();
  near(halfway.b, [0, 0, 1]);
  expect(timeline.at(1).axisA).toBeNull();
  expect(timeline.at(1.25 / 2.75)).toEqual(halfway);
});

test("a Bell pair has maximally mixed local states and definite Pauli correlations", () => {
  const frame = pairFrame(bell);
  near(frame.a, [0, 0, 0]);
  near(frame.b, [0, 0, 0]);
  near(frame.correlations, [1, -1, 1]);
  near(frame.probabilities, [.5, 0, 0, .5]);
  expect(frame.purity).toBeCloseTo(.5, 12);
  expect(frame.concurrence).toBeCloseTo(1, 12);
  const singlet = run("HA", "CNOT_AB", "CZ", "XB").final;
  near(singlet.correlations, [-1, -1, -1]);
  const partial = run("HA", "CNOT_AB").at(.75);
  expect(partial.concurrence).toBeCloseTo(Math.SQRT1_2, 12);
  expect(partial.purity).toBeCloseTo(.75, 12);
});

test("basis amplitudes, marginal means and correlations agree for all pairs of detectors", () => {
  const frame = pairFrame(generic);
  for (const [a, axisA] of bases.entries()) for (const [b, axisB] of bases.entries()) {
    const { state, probabilities } = pairBasis(generic, [axisA, axisB]);
    const [p, q, r, s] = probabilities;
    expect(p + q + r + s).toBeCloseTo(1, 12);
    expect(p + q - r - s).toBeCloseTo(frame.a[a], 12);
    expect(p + r - q - s).toBeCloseTo(frame.b[b], 12);
    if (a === b) expect(p + s - q - r).toBeCloseTo(frame.correlations[a], 12);
    near(probabilities, state.map(({ re, im }) => re ** 2 + im ** 2));
  }
  const quarter = run("HA", "CNOT_AB", "XB", "SA").final.state;
  near(pairProbabilities(quarter, "Y", "X"), [.5, 0, 0, .5]);
  near(pairProbabilities(quarter, "X", "Y"), [0, .5, .5, 0]);
});

test("the comparison distinguishes relative phases hidden from every same-axis detector", () => {
  const quarter = PAIR_PUZZLES.find(p => p.id === "pair-quarter")!;
  const target = quarter.target!;
  const other = simulatePair(quarter, ["HA", "CNOT_AB", "XB", "SB"]).final.state;
  expect(pairFidelity(other, target)).toBeCloseTo(0, 12);
  for (const axis of bases) {
    const comparison = compareDetectors(other, target, [axis, axis]);
    expect(comparison.difference).toBeNull();
    expect(comparison.suggestion).toEqual(["X", "Y"]);
  }
  const xy = compareDetectors(other, target, ["X", "Y"]);
  near(xy.current, [.5, 0, 0, .5]);
  near(xy.goal, [0, .5, .5, 0]);
  expect(xy.difference?.event).toBe("agree");
  expect(xy.suggestion).toBeNull();
  // YX is equally informative with reversed predictions. Keep it selected.
  const yx = compareDetectors(other, target, ["Y", "X"]);
  near(yx.current, xy.goal);
  near(yx.goal, xy.current);
  expect(yx.suggestion).toBeNull();
  const phased = target.map(({ re, im }) => ({ re: -im, im: re })) as PairState;
  expect(compareDetectors(phased, target, ["X", "Y"])).toMatchObject({ difference: null, suggestion: null });
});

test("comparison finds the largest observable probability gap across all missions and detector pairs", () => {
  const settings = bases.flatMap(a => bases.map(b => [a, b] as [Basis, Basis]));
  for (const puzzle of PAIR_PUZZLES) {
    const target = puzzle.target!;
    const run = simulatePair(puzzle, puzzle.solution);
    for (const state of [puzzle.initial, run.at(.37).state, run.final.state]) {
      // Independently check all subsets of the four possible detector outcomes.
      const gaps = settings.map(setting => {
        const actual = pairProbabilities(state, ...setting);
        const desired = pairProbabilities(target, ...setting);
        return Math.max(...Array.from({ length: 16 }, (_, mask) =>
          actual.reduce((sum, p, i) => mask & (1 << i) ? sum + p - desired[i] : sum, 0)));
      });
      const best = Math.max(...gaps);
      for (const [i, setting] of settings.entries()) {
        const { difference, suggestion } = compareDetectors(state, target, setting);
        const gap = difference ? Math.abs(difference.current - difference.goal) : 0;
        expect(gap).toBeCloseTo(gaps[i], 10);
        if (!suggestion) expect(gap).toBeCloseTo(best, 10);
        else {
          const chosen = settings.findIndex(([a, b]) => a === suggestion[0] && b === suggestion[1]);
          expect(gaps[chosen]).toBeCloseTo(best, 10);
          expect(gaps[chosen]).toBeGreaterThan(gap + 1e-10);
        }
      }
    }
  }
});

test("local projective measurement collapses a Bell pair and repeated measurements are stable", () => {
  for (const basis of bases) for (const outcome of [0, 1]) {
    const first = measurePair(bell, "A", basis, () => outcome ? .9 : .1);
    expect(first.probability).toBeCloseTo(.5, 12);
    expect(first.outcome).toBe(outcome);
    expect(pairFrame(first.state).concurrence).toBeCloseTo(0, 12);
    const again = measurePair(first.state, "A", basis, () => outcome ? .01 : .99);
    const partner = measurePair(first.state, "B", basis, () => .5);
    expect(again.outcome).toBe(outcome);
    expect(again.probability).toBeCloseTo(1, 12);
    expect(partner.outcome).toBe(basis === "Y" ? 1 - outcome : outcome);
    expect(partner.probability).toBeCloseTo(1, 12);
  }
  expect(measurePair(ket(3), "B", "Z", () => 0).outcome).toBe(1);
  expect(measurePair(ket(0), "A", "Z", () => .999).outcome).toBe(0);
  expect(() => measurePair(bell, "A", "X", () => 1)).toThrow();
});

test("the unconditioned partner state stays unchanged in every measurement basis", () => {
  const partial = run("HA", "TA", "HA", "CNOT_AB", "HB", "SB").final;
  for (const basis of bases) for (const wire of ["A", "B"] as const) {
    const partner = wire === "A" ? "b" : "a";
    const mean: Vec3 = [0, 0, 0];
    for (const sample of [.001, .999]) {
      const result = measurePair(partial.state, wire, basis, () => sample);
      const local = pairFrame(result.state)[partner];
      for (let j = 0; j < 3; j++) mean[j] += local[j] * result.probability;
    }
    near(mean, partial[partner]);
  }
});

test("global phase leaves the score intact and a relative sign can make the score zero", () => {
  const rotated = bell.map(({ re, im }) => ({ re: -im, im: re })) as PairState;
  expect(pairFidelity(rotated, bell)).toBeCloseTo(1, 12);
  const changed = applyPairGate(bell, "CZ");
  near(pairFrame(changed).probabilities, pairFrame(bell).probabilities);
  expect(pairFidelity(changed, bell)).toBeCloseTo(0, 12);
});

test("sandbox runs have no score and campaign runs enforce both palette and gate cap", () => {
  const sandbox = run("HA", "CNOT_AB");
  expect(sandbox.final.score).toBeNull();
  expect(sandbox.solved).toBe(false);
  const first = PAIR_PUZZLES[0];
  const long = simulatePair(first, ["XA", "XA", ...first.solution]);
  const excluded = simulatePair({ ...first, allowedGates: ["HA"] }, first.solution);
  for (const trial of [long, excluded]) {
    expect(trial.final.score).toBeCloseTo(1, 12);
    expect(trial.constraint).toBeTruthy();
    expect(trial.solved).toBe(false);
  }
  const empty = run();
  expect(empty.boundaries).toEqual([0]);
  expect(empty.final.gateIndex).toBe(-1);
  expect(empty.at(.5)).toEqual(empty.final);
});
