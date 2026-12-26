import type { Vec3 } from "./quantum";

export const AXES = ["X", "Y", "Z"] as const;
export type Basis = 0 | 1 | 2;
export type Model = { label: string; vector: Vec3 };
export type Measurement = { basis: Basis; outcomes: boolean[]; quality: number };
export type Mystery = { title: string; models: Model[]; source: number; budget: number; tip: string };
export const CASES = 5;
export const THRESHOLD = 0.8;

const north: Model = { label: "|0⟩", vector: [0, 0, 1] };
const south: Model = { label: "|1⟩", vector: [0, 0, -1] };
const x: Model = { label: "|+x⟩", vector: [1, 0, 0] };
const minusX: Model = { label: "|−x⟩", vector: [-1, 0, 0] };
const y: Model = { label: "|+y⟩", vector: [0, 1, 0] };
const minusY: Model = { label: "|−y⟩", vector: [0, -1, 0] };
const equator = [x, minusX, y, minusY];
const phases = [45, 135, 225, 315].map((degrees): Model => {
  const phi = degrees * Math.PI / 180;
  return { label: "ϕ " + degrees + "°", vector: [Math.cos(phi), Math.sin(phi), 0] };
});

export function mystery(index: number, random = Math.random): Mystery {
  const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];
  const cases = [
    { title: "North or south", budget: 4, models: [north, south],
      tip: "Try Z. A + result means |0⟩ and a − means |1⟩. X and Y are coin flips for both states." },
    { title: "Three directions", budget: 9, models: [pick([north, south]), pick([x, minusX]), pick([y, minusY])],
      tip: "A single − rules out every state that predicts 100% + on that axis." },
    { title: "On the equator", budget: 10, models: equator,
      tip: "Look for an axis that produces both signs. That rules out both of its poles." },
    { title: "Six poles", budget: 12, models: [north, south, ...equator],
      tip: "Measure along different axes. A mixed result can narrow the field faster than another repeat." },
    { title: "Eight phases", budget: 18, models: [...equator, ...phases],
      tip: "All eight states lie on the equator. Phase ϕ runs from +x toward +y. Compare both X and Y." },
  ];
  const level = cases[index];
  return { ...level, source: Math.floor(random() * level.models.length) };
}

// Born rule for the +1 eigenspace of a Pauli measurement.
export function positive(model: Model, basis: Basis) {
  return (1 + model.vector[basis]) / 2;
}

// The prior is uniform. For this short experiment (at most 18 fresh
// preparations) the product is well within floating point range.
export function posterior(models: Model[], data: Measurement[]) {
  const weights = models.map(model => {
    let weight = 1;
    for (const { basis, outcomes } of data) {
      const p = positive(model, basis);
      for (const plus of outcomes) weight *= plus ? p : 1 - p;
    }
    return weight;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map(weight => weight / total);
}

// Expected information gain in bits, before sampling. Count the equivalent
// orderings for each number of + outcomes in the selected batch.
const multiplicities = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]];
export function expectedGain(models: Model[], prior: number[], basis: Basis, shots: number) {
  let gain = 0;
  multiplicities[shots].forEach((ways, plus) => {
    const likelihood = models.map(model => {
      const p = positive(model, basis);
      return p ** plus * (1 - p) ** (shots - plus);
    });
    const marginal = likelihood.reduce((sum, p, i) => sum + prior[i] * p, 0);
    if (marginal === 0) return;
    likelihood.forEach((p, i) => {
      if (p > 0) gain += ways * prior[i] * p * Math.log2(p / marginal);
    });
  });
  return Math.max(0, gain);
}

export function evidence(level: Mystery, data: Measurement[]) {
  const remaining = level.budget - data.reduce((sum, m) => sum + m.outcomes.length, 0);
  const odds = posterior(level.models, data);
  const peak = Math.max(...odds);
  // Trigonometric probabilities can leave an exact 4/5 posterior a few
  // floating-point steps below 0.8. Compare before formatting for display.
  return { odds, peak, remaining, canLock: peak + 1e-12 >= THRESHOLD || remaining === 0 };
}

export function measure(level: Mystery, data: Measurement[], basis: Basis, batch: 1 | 3, random = Math.random): Measurement | null {
  const { odds, remaining, peak } = evidence(level, data);
  const shots = Math.min(batch, remaining);
  if (!shots || peak === 1) return null;
  const gains = AXES.map((_, i) => expectedGain(level.models, odds, i as Basis, shots));
  const best = Math.max(...gains);
  const p = positive(level.models[level.source], basis);
  return {
    basis,
    quality: best > 0 ? gains[basis] / best : 0,
    outcomes: Array.from({ length: shots }, () => random() < p),
  };
}

export function scoreCase(level: Mystery, data: Measurement[], guess: number, streak: number) {
  const { odds, peak } = evidence(level, data);
  const quality = data.reduce((sum, m) => sum + m.quality, 0) / Math.max(1, data.length);
  // Full credit for the best-supported inference, including ties. Neither
  // score consults the hidden state, and blind guesses cannot build a streak.
  const supported = quality > 1e-9 && peak - odds[guess] < 1e-9;
  const strategy = Math.round(100 * quality);
  const deduction = quality > 1e-9 ? Math.round(100 * odds[guess] / peak) : 0;
  const bonus = supported ? 25 * streak : 0;
  return { supported, strategy, deduction, bonus, points: strategy + deduction + bonus };
}
