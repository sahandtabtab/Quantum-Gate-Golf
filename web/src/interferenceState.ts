import { pairFrame } from "./pairs";
import type { ExperimentFrame, ExperimentRun } from "./dynamics";
import type { Complex } from "./quantum";

const half = Math.SQRT1_2;
const split = (z: Complex) => ({ re: z.re * half, im: z.im * half });

// After the controlled pulses and before the optional reference phase and
// recombiner. Basis order is A0, A1, B0, B1. A Bloch vector alone would
// lose the phase between the two branches.
export function jointFrame({ spinor: [alpha, beta] }: ExperimentFrame) {
  return pairFrame([{ re: half, im: 0 }, { re: 0, im: 0 }, split(alpha), split(beta)]);
}

// Sample the actual spinor at every point on the trail, including mid-pulse.
export function jointTrajectory(run: ExperimentRun) {
  return { duration: run.duration, at: (t: number) => jointFrame(run.at(t)) };
}

export function pathTrajectory(run: ExperimentRun): ExperimentRun {
  function project(frame: ExperimentFrame): ExperimentFrame {
    const { a, purity } = jointFrame(frame);
    return { ...frame, mean: a, vectors: [a], axis: null, purity, coherence: Math.hypot(a[0], a[1]) };
  }
  return { ...run, at: t => project(run.at(t)), final: project(run.final) };
}
