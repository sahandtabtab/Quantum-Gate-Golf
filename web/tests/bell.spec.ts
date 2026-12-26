import { expect, test } from "@playwright/test";
import { bellExperiment, bellSetting, DEFAULT_BELL_ANGLES, sampleBell, type BellAngles } from "../src/bell";
import { PAIR_SANDBOX, applyPairGate, pairFrame, pairProbabilities, simulatePair, type PairGate } from "../src/pairs";
import type { Vec3 } from "../src/quantum";

const prepare = (...gates: PairGate[]) => simulatePair(PAIR_SANDBOX, gates).final.state;
const phi = prepare("HA", "CNOT_AB");
const singlet = prepare("HA", "CNOT_AB", "CZ", "XB");
const radians = (degrees: number) => degrees * Math.PI / 180;

function near(actual: number[], expected: number[]) {
  expected.forEach((p, i) => expect(actual[i]).toBeCloseTo(p, 12));
}

test("the default directions reach the CHSH maximum with both signs", () => {
  const positive = bellExperiment(phi);
  const negative = bellExperiment(singlet);
  near(positive.correlations, [1, 1, 1, -1].map(x => x * Math.SQRT1_2));
  expect(positive.s).toBeCloseTo(2 * Math.SQRT2, 12);
  expect(negative.s).toBeCloseTo(-2 * Math.SQRT2, 12);
  expect(negative.score).toBeCloseTo(positive.score, 12);
  expect(positive.violates && negative.violates).toBe(true);
});

test("product states respect the local bound including exact equality", () => {
  const zero = prepare();
  const saturated = bellExperiment(zero, [0, 0, 0, 0]);
  expect(saturated.s).toBe(2);
  expect(saturated.violates).toBe(false);
  for (const state of [zero, prepare("HA", "TB", "HB"), prepare("HA", "SA", "HB", "TB")]) {
    for (let j = 0; j < 36; j++) {
      const angles: BellAngles = [j * 7, j * -11, 135 - j * 2, 90 + j * 21];
      const result = bellExperiment(state, angles);
      expect(result.score).toBeLessThanOrEqual(2 + 1e-12);
      expect(result.violates).toBe(false);
    }
  }
});

test("single-wire marginals are independent of the other detector for a complex pair", () => {
  const state = prepare("HA", "TA", "HA", "CNOT_AB", "HB", "SB", "TA");
  const frame = pairFrame(state);
  const positive = ([x, , z]: Vec3, angle: number) =>
    (1 + x * Math.sin(radians(angle)) + z * Math.cos(radians(angle))) / 2;
  for (const a of [-124, 0, 63.25]) for (const b of [-72, 96, 180]) {
    const { probabilities, correlation } = bellSetting(state, a, b);
    const [pp, pm, mp, mm] = probabilities;
    expect(Math.min(...probabilities)).toBeGreaterThanOrEqual(0);
    expect(pp + pm + mp + mm).toBeCloseTo(1, 12);
    expect(pp + pm).toBeCloseTo(positive(frame.a, a), 12);
    expect(pp + mp).toBeCloseTo(positive(frame.b, b), 12);
    expect(correlation).toBeCloseTo(pp + mm - pm - mp, 12);
  }
  near(bellSetting(state, 90, 0).probabilities, pairProbabilities(state, "X", "Z"));
  near(bellSetting(state, 0, 90).probabilities, pairProbabilities(state, "Z", "X"));
});

test("local rotations change the preferred axes and a relative i phase removes the XX term", () => {
  const tilted = applyPairGate(phi, "YA", .25);
  const phased = applyPairGate(phi, "SA");
  const a = 31.5, b = -48;
  const measured = bellSetting(tilted, a, b);
  expect(measured.correlation).toBeCloseTo(Math.cos(radians(a - b - 45)), 12);
  near(measured.probabilities, bellSetting(tilted, a + 360, b - 720).probabilities);
  expect(bellExperiment(tilted, [45, 135, 45, -45]).score).toBeCloseTo(2 * Math.SQRT2, 12);
  expect(bellSetting(phased, a, b).correlation).toBeCloseTo(Math.cos(radians(a)) * Math.cos(radians(b)), 12);
  expect(pairFrame(phased).concurrence).toBeCloseTo(1, 12);
  expect(bellExperiment(phased).violates).toBe(false);
});

test("sampling uses independent copies and counts ++, +−, −+, −− for each setting", () => {
  let draws = 0;
  const sample = sampleBell(phi, [0, 90, 0, 90], 4, () => [.125, .375, .625, .875][draws++ % 4]);
  expect(draws).toBe(16);
  expect(sample.counts).toEqual([[2, 0, 0, 2], [1, 1, 1, 1], [1, 1, 1, 1], [2, 0, 0, 2]]);
  expect(sample.settings[0].probabilities).toEqual([.5, 0, 0, .5]);
  expect(sample.correlations).toEqual([1, 0, 0, 1]);
  expect(sample.s).toBe(0);
  const minusX = prepare("XA", "HA");
  const boundary = sampleBell(minusX, [90, 90, 0, 0], 1, () => 0);
  expect(boundary.counts[0]).toEqual([0, 0, 1, 0]);
});

test("finite samples can exceed the local bound by chance without changing the prediction", () => {
  const product = prepare("HA", "SA", "HB", "SB");
  const draws = [.125, .875, .125, .375];
  const sample = sampleBell(product, DEFAULT_BELL_ANGLES, 1, () => draws.shift()!);
  expect(sample.s).toBe(4);
  expect(bellExperiment(product).score).toBeCloseTo(0, 12);
});

test("invalid angles, counts and random draws are rejected", () => {
  expect(() => bellSetting(phi, 0, NaN)).toThrow();
  for (const shots of [0, -1, 1.25, Infinity]) {
    expect(() => sampleBell(phi, DEFAULT_BELL_ANGLES, shots)).toThrow();
  }
  expect(() => sampleBell(phi, DEFAULT_BELL_ANGLES, 1, () => 1)).toThrow();
});
