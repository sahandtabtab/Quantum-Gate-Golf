import { expect, test } from "@playwright/test";
import { EXPERIMENTS, brightPort, probeCoherence, gateInfo, simulateExperiment, waveformGate, waveformInfo } from "../src/dynamics";
import { jointTrajectory, pathTrajectory } from "../src/interferenceState";
import { blochVector, sequenceMatrix, sequenceStates, type Vec3 } from "../src/quantum";

function experiment(id: string) {
  const result = EXPERIMENTS.find((item) => item.id === id);
  if (!result) throw new Error(`Missing experiment ${id}`);
  return result;
}

function vectorNear(actual: Vec3, expected: Vec3) {
  for (let i = 0; i < 3; i++) expect(actual[i]).toBeCloseTo(expected[i], 11);
}

test("all lab challenges have distinct ids, playable starts and reachable objectives", () => {
  expect(new Set(EXPERIMENTS.map((exp) => exp.id)).size).toBe(EXPERIMENTS.length);
  for (const exp of EXPERIMENTS) {
    expect(simulateExperiment(exp, []).solved, exp.id).toBe(false);
    const start = simulateExperiment(exp, exp.preset);
    expect(start.constraint, exp.id).toBeNull();
    expect(start.solved, exp.id).toBe(false);
    const run = simulateExperiment(exp, exp.solution);
    expect(run.constraint, exp.id).toBeNull();
    expect(run.solved, `${exp.id} scored ${run.final.score}`).toBe(true);
    expect(run.boundaries).toHaveLength(exp.solution.length + 1);
    expect(run.boundaries.at(-1)).toBe(1);
    expect(run.final.gateIndex).toBe(exp.solution.length - 1);
    expect(run.final.gateProgress).toBe(1);
    vectorNear(run.at(0).mean, exp.initial);
    for (const t of [0, .1, .45, .98, 1]) {
      const frame = run.at(t);
      expect(frame.time).toBeCloseTo(t * run.duration, 12);
      expect(Math.max(...frame.vectors.map((v) => Math.hypot(...v)))).toBeLessThanOrEqual(1 + 1e-12);
      expect(frame.purity).toBeGreaterThanOrEqual(.5);
      expect(frame.purity).toBeLessThanOrEqual(1);
      expect(frame.score).toBeGreaterThanOrEqual(0);
      expect(frame.score).toBeLessThanOrEqual(1);
    }
  }
});

test("a fixed amplitude error follows each spin across different rotation axes", () => {
  const exp = experiment("ensemble-inversion");
  const raw = simulateExperiment(exp, ["X180"]);
  expect(raw.final.vectors).toHaveLength(401);
  expect(raw.final.score).toBeCloseTo(Math.sin(.4 * Math.PI) ** 2, 12);
  expect(raw.final.probability).toBeLessThan(1 - raw.final.score);
  const run = simulateExperiment(exp, exp.solution);
  for (const index of [0, 15, 200, 342, 400]) {
    const epsilon = (index - 200) / 1000;
    const spin = sequenceStates(exp.solution, undefined, epsilon).at(-1)!;
    vectorNear(run.final.vectors[index], blochVector(spin));
  }
  expect(run.final.score).toBeGreaterThan(raw.final.score);
});

test("finite detuning tilts the rotation axis and increases the precession rate", () => {
  const run = simulateExperiment(experiment("ensemble-detuning"), ["X180"]);
  const norm = Math.hypot(1, .2);
  const theta = Math.PI * norm;
  const x = .2 * (1 - Math.cos(theta)) / (norm * norm);
  const y = -Math.sin(theta) / norm;
  const z = (Math.cos(theta) + .2 ** 2) / (norm * norm);
  vectorNear(run.final.vectors[0], [-x, y, z]);
  vectorNear(run.final.vectors[200], [0, 0, -1]);
  vectorNear(run.final.vectors[400], [x, y, z]);
});

test("static detuning fans out and refocuses, while dephasing survives the echo", () => {
  const exp = experiment("echo-static");
  const run = simulateExperiment(exp, exp.solution);
  const spread = run.at(run.boundaries[1]);
  vectorNear(spread.vectors[0], [-1, 0, 0]);
  vectorNear(spread.vectors[100], [0, -1, 0]);
  vectorNear(spread.vectors[300], [0, 1, 0]);
  expect(spread.coherence).toBeCloseTo(1 / 401, 12);
  expect(run.final.coherence).toBeCloseTo(1, 12);
  expect(run.final.purity).toBeCloseTo(1, 12);
  const decay = simulateExperiment(experiment("echo-decay"), exp.solution);
  vectorNear(decay.final.mean, [.5, 0, 0]);
  expect(decay.final.purity).toBeCloseTo(.625, 12);
  expect(decay.final.score).toBeCloseTo(.75, 12);
});

test("linear drift is integrated over free time and canceled by symmetric refocusing", () => {
  const exp = experiment("echo-drift");
  const single = simulateExperiment(exp, exp.preset);
  // Positive endpoint accumulates 2.5π before the pulse and 3.5π after it.
  vectorNear(single.final.vectors[400], [0, -1, 0]);
  expect(single.final.coherence).toBeLessThan(.01);
  const pair = simulateExperiment(exp, exp.solution);
  expect(pair.final.coherence).toBeCloseTo(1, 12);
  vectorNear(pair.final.mean, [0, 1, 0]);
});

test("dephasing and relaxation have different continuous rates and preserve mixed radii through pulses", () => {
  const exp = experiment("open-mixed");
  const dephase = simulateExperiment(exp, ["DEPHASE"]);
  vectorNear(dephase.at(.5).mean, [Math.SQRT1_2, 0, 0]);
  expect(dephase.final.purity).toBeCloseTo(.625, 12);
  const rotateMixed = simulateExperiment(exp, ["DEPHASE", "YM90"]);
  expect(rotateMixed.at(5 / 6).purity).toBeCloseTo(.625, 12);
  expect(rotateMixed.final.score).toBeCloseTo(1, 12);
  const relax = simulateExperiment(exp, ["RELAX", "RELAX"]);
  vectorNear(relax.at(.25).mean, [2 ** (-.25), 0, 1 - Math.SQRT1_2]);
  vectorNear(relax.final.mean, [.5, 0, .75]);
  const excited = simulateExperiment(experiment("open-relax"), ["RELAX"]);
  vectorNear(excited.final.mean, [0, 0, 0]);
  expect(excited.final.purity).toBeCloseTo(.5, 12);
});

test("identical Bloch vectors have opposite port probabilities after 2π and 4π", () => {
  const exp = experiment("phase-bright");
  const run = simulateExperiment(exp, exp.solution);
  expect(run.at(.25).phase).toBeNull();
  expect(run.at(.25).probability).toBeCloseTo(.5, 12);
  vectorNear(run.at(.5).mean, run.final.mean);
  expect(run.at(.5).overlap.re).toBeCloseTo(-1, 12);
  expect(run.at(.5).probability).toBeCloseTo(0, 12);
  expect(run.final.overlap.re).toBeCloseTo(1, 12);
  expect(run.final.probability).toBeCloseTo(1, 12);
});

test("the quadrature measurement distinguishes +i from −i and agrees with pulse matrices", () => {
  const exp = experiment("phase-quadrature");
  const plus = simulateExperiment(exp, exp.solution).final;
  const minus = simulateExperiment(exp, exp.preset).final;
  expect(plus.probability).toBeCloseTo(minus.probability, 12);
  expect(plus.phase).toBeCloseTo(Math.PI / 2, 12);
  expect(minus.phase).toBeCloseTo(-Math.PI / 2, 12);
  expect(plus.score).toBeCloseTo(1, 12);
  expect(minus.score).toBeCloseTo(0, 12);
  for (const a of exp.allowedGates) for (const b of exp.allowedGates) {
    const actual = simulateExperiment(exp, [a, b]).final.spinor;
    const matrix = sequenceMatrix([a, b]);
    for (const i of [0, 1]) {
      expect(actual[i].re).toBeCloseTo(matrix[i][0].re, 12);
      expect(actual[i].im).toBeCloseTo(matrix[i][0].im, 12);
    }
  }
});

test("waveform playback preserves sign, duration, zero fields and integrated area", () => {
  const exp = experiment("control-tip");
  const negative = waveformGate(0, -1, 0, .5);
  expect(waveformInfo(negative)).toEqual({ x: 0, y: -1, z: 0, duration: .5 });
  const run = simulateExperiment(exp, [negative, waveformGate(0, 0, 0), waveformGate(0, .5, 0, 1)]);
  expect(run.boundaries).toEqual([0, 2 / 7, 3 / 7, 1]);
  vectorNear(run.at(1 / 7).mean, [-Math.SQRT1_2, 0, Math.SQRT1_2]);
  vectorNear(run.at(2.5 / 7).mean, [-1, 0, 0]);
  expect(run.at(2.5 / 7).axis).toBeNull();
  vectorNear(run.final.mean, [0, 0, 1]);
  expect(() => waveformGate(0, 0, NaN)).toThrow();
  expect(() => waveformGate(0, 1.01, 0)).toThrow();
  expect(() => waveformGate(0, 1, 0, 0)).toThrow();
  expect(() => waveformInfo("field:0,1,0")).toThrow();
});

test("one full drive component rotates by π/4 per sample and simultaneous components add as vectors", () => {
  const exp = experiment("control-tip");
  const single = simulateExperiment(exp, [waveformGate(0, 1, 0)]);
  vectorNear(single.final.mean, [Math.SQRT1_2, 0, Math.SQRT1_2]);
  const dual = simulateExperiment(exp, [waveformGate(1, 1, 0)]);
  const angle = Math.PI * Math.SQRT2 / 4;
  const component = Math.sin(angle) / Math.SQRT2;
  vectorNear(dual.final.mean, [component, -component, Math.cos(angle)]);
});

test("reverse scrubbing is deterministic and independent of later draft edits", () => {
  const exp = experiment("ensemble-tip");
  const draft = [...exp.solution];
  const run = simulateExperiment(exp, draft);
  const sample = run.at(.313);
  draft.length = 0;
  expect(run.at(2)).toEqual(run.final);
  expect(run.at(-1).time).toBe(0);
  expect(run.at(.313)).toEqual(sample);
  expect(run.duration).toBe(exp.solution.reduce((sum, gate) => sum + gateInfo(gate).duration, 0));
  const empty = simulateExperiment(exp, draft);
  expect(empty.boundaries).toEqual([0]);
  expect(empty.final.gateIndex).toBe(-1);
  expect(empty.final.time).toBe(0);
});

test("perfect scores still require valid gates, elapsed waits, storage, and pulse counts", () => {
  for (const [id, gates] of [
    ["echo-static", ["X180"]],
    ["open-store", ["Y90", "YM90"]],
    ["phase-bright", ["X90", "XM90"]],
    ["phase-dark", ["X180", "X180", "X90", "XM90"]],
    ["phase-dark", ["XM360"]],
    ["control-tip", Array(8).fill(waveformGate(0, .125, 0, .5))],
  ] as const) {
    const run = simulateExperiment(experiment(id), [...gates]);
    expect(run.final.score, id).toBeCloseTo(1, 12);
    expect(run.constraint, id).toBeTruthy();
    expect(run.solved, id).toBe(false);
  }
});

test("Rabi spread scales x and y together but leaves the longitudinal drive calibrated", () => {
  const exp = experiment("control-rabi");
  const result = simulateExperiment(exp, [waveformGate(.5, -.75, 1)]).final;
  expect(result.vectors).toHaveLength(401);
  for (const i of [0, 100, 200, 400]) {
    const scale = .8 + i / 1000;
    const ideal = simulateExperiment(experiment("control-tip"), [waveformGate(.5 * scale, -.75 * scale, 1)]);
    vectorNear(result.vectors[i], ideal.final.mean);
  }
  expect(simulateExperiment(exp, exp.preset).final.score).toBeCloseTo((1 + Math.cos(Math.PI / 10)) / 2, 10);
});

test("resonance offsets persist during zero-drive slices and add to the programmed z field", () => {
  const exp = experiment("control-offset");
  const drive = waveformGate(1, 0, 0);
  const result = simulateExperiment(exp, [drive, waveformGate(0, 0, 0), waveformGate(0, 0, .25)]).final;
  for (const i of [0, 200, 400]) {
    const dz = (i - 200) / 1000;
    const ideal = simulateExperiment(experiment("control-tip"), [
      waveformGate(1, 0, dz), waveformGate(0, 0, dz), waveformGate(0, 0, .25 + dz),
    ]);
    vectorNear(result.vectors[i], ideal.final.mean);
  }
  expect(simulateExperiment(exp, exp.solution).final.score).toBeCloseTo(.999663894, 8);
});

test("the Ramsey probe and opposite points on the slit screen agree with the Hadamard test", () => {
  const exp = experiment("phase-quadrature");
  const run = simulateExperiment(exp, exp.solution);
  for (const t of [0, .23, .5, .76, 1]) {
    const { spinor: [a, b], overlap } = run.at(t);
    for (const phase of [-154, 0, 48, 90, 180]) {
      const phi = phase * Math.PI / 180;
      // Probability of measuring 0 after adding e^(iφ)|0⟩ to U|0⟩.
      const expected = ((Math.cos(phi) + a.re) ** 2 + (Math.sin(phi) + a.im) ** 2 + b.re ** 2 + b.im ** 2) / 4;
      const probe = probeCoherence(overlap, phase);
      expect(2 * expected - 1).toBeCloseTo(probe.re, 12);
      expect(Math.hypot(probe.re, probe.im)).toBeCloseTo(Math.hypot(a.re, a.im), 12);
      expect(brightPort(overlap, phase)).toBeCloseTo(expected, 12);
      expect(brightPort(overlap, phase + 180)).toBeCloseTo(1 - expected, 12);
    }
  }
});

test("the path and spin reductions describe the same pre-readout state at every pulse fraction", () => {
  const run = simulateExperiment(experiment("phase-dark"), ["X180", "X180"]);
  const pair = jointTrajectory(run);
  const path = pathTrajectory(run);
  for (const t of [0, .125, .25, .5, .75, 1]) {
    const f = pair.at(t);
    const theta = Math.PI * t;
    vectorNear(f.a, [Math.cos(theta), 0, 0]);
    vectorNear(path.at(t).mean, f.a);
    vectorNear(f.b, [0, -.5 * Math.sin(2 * theta), Math.cos(theta) ** 2]);
    expect(f.probabilities.reduce((x, y) => x + y)).toBeCloseTo(1, 12);
    expect(f.concurrence).toBeCloseTo(Math.sin(theta), 12);
    expect(f.concurrence ** 2 + path.at(t).coherence ** 2).toBeCloseTo(1, 12);
    expect(run.at(t).probability).toBeCloseTo((1 + f.a[0]) / 2, 12);
  }
  expect(pair.at(1).state[2].re).toBeCloseTo(-Math.SQRT1_2, 12);
  const quarter = experiment("phase-quadrature");
  const turn = simulateExperiment(quarter, quarter.solution);
  vectorNear(pathTrajectory(turn).final.mean, [0, 1, 0]);
  expect(jointTrajectory(turn).at(1).state[2].im).toBeCloseTo(Math.SQRT1_2, 12);
});
