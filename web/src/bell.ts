import type { PairProbabilities, PairState } from "./pairs";

/** Detector directions in degrees from +z toward +x. */
export type BellAngles = [a0: number, a1: number, b0: number, b1: number];
export const DEFAULT_BELL_ANGLES: BellAngles = [0, 90, 45, -45];

/** Joint outcomes are ordered ++, +−, −+, −− with A first. */
export type BellSetting = { probabilities: PairProbabilities; correlation: number };
type Settings<T> = [a0b0: T, a0b1: T, a1b0: T, a1b1: T];
export type BellValues = Settings<number>;
export type BellResult = {
  settings: Settings<BellSetting>;
  correlations: BellValues;
  s: number;
  score: number;
  violates: boolean;
};
export type BellSample = BellResult & {
  counts: Settings<PairProbabilities>;
  shotsPerSetting: number;
};

// Rows are the +1 and −1 eigenvectors of sin(θ) X + cos(θ) Z.
function detector(degrees: number) {
  if (!Number.isFinite(degrees)) throw new RangeError("Detector angles must be finite.");
  const angle = degrees % 360;
  const half = angle * Math.PI / 360;
  // Share exactly equal weights at ±X, including draws at the zero boundary.
  if (Math.abs(angle) % 180 === 90) {
    const h = Math.SQRT1_2;
    return Math.sin(angle * Math.PI / 180) > 0 ? [[h, h], [-h, h]] : [[h, -h], [h, h]];
  }
  const c = Math.abs(angle) === 180 ? 0 : Math.cos(half);
  const s = Math.sin(half);
  return [[c, s], [-s, c]];
}

function setting(weights: PairProbabilities): BellSetting {
  const total = weights.reduce((sum, p) => sum + p, 0);
  if (!(total > 0 && Number.isFinite(total))) throw new RangeError("Expected a nonzero finite pair state.");
  const probabilities = weights.map(p => p / total) as PairProbabilities;
  const [pp, pm, mp, mm] = probabilities;
  return { probabilities, correlation: pp + mm - pm - mp };
}

export function bellSetting(state: PairState, a: number, b: number): BellSetting {
  const A = detector(a);
  const B = detector(b);
  const weights: PairProbabilities = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const left = A[k >> 1];
    const right = B[k & 1];
    // Add the four complex amplitudes coherently before applying the Born rule.
    let re = 0, im = 0;
    for (let j = 0; j < 4; j++) {
      const projection = left[j >> 1] * right[j & 1];
      re += projection * state[j].re;
      im += projection * state[j].im;
    }
    weights[k] = re * re + im * im;
  }
  return setting(weights);
}

function summarize(settings: Settings<BellSetting>): BellResult {
  const correlations = settings.map(item => item.correlation) as BellValues;
  const [e00, e01, e10, e11] = correlations;
  const s = e00 + e01 + e10 - e11;
  const score = Math.abs(s);
  // Roundoff at the local bound must not register as a violation.
  return { settings, correlations, s, score, violates: score > 2 + 16 * Number.EPSILON };
}

export function bellExperiment(state: PairState, angles: BellAngles = DEFAULT_BELL_ANGLES): BellResult {
  const [a0, a1, b0, b1] = angles;
  return summarize([
    bellSetting(state, a0, b0), bellSetting(state, a0, b1),
    bellSetting(state, a1, b0), bellSetting(state, a1, b1),
  ]);
}

/** Each draw measures a fresh copy. A finite sample can cross the local
 * bound by chance, so its score is an estimate, separate from the prediction. */
export function sampleBell(state: PairState, angles: BellAngles, shotsPerSetting: number, random = Math.random): BellSample {
  if (!Number.isSafeInteger(shotsPerSetting) || shotsPerSetting < 1) {
    throw new RangeError("Use a positive integer number of shots per setting.");
  }
  const { settings } = bellExperiment(state, angles);
  const counts = settings.map(({ probabilities }) => {
    const row: PairProbabilities = [0, 0, 0, 0];
    const [p, q, r, s] = probabilities;
    const total = p + q + r + s;
    for (let shot = 0; shot < shotsPerSetting; shot++) {
      const draw = random();
      if (!(draw >= 0 && draw < 1)) throw new RangeError("Measurement draws must lie in [0, 1).");
      const value = draw * total;
      row[value < p ? 0 : value < p + q ? 1 : value < p + q + r ? 2 : 3]++;
    }
    return row;
  }) as Settings<PairProbabilities>;
  const estimate = summarize(counts.map(setting) as Settings<BellSetting>);
  return { ...estimate, counts, shotsPerSetting };
}
