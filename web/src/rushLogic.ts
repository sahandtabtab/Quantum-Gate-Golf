import { STANDARD_GATES, applyGate, blochVector, fidelity, type QubitState } from "./quantum";

const GATES = ["H", "X", "Y", "Z", "S", "SDG", "T", "TDG"];

function shuffle<T>(values: T[]) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function question(start: QubitState, lastAnswer = "") {
  const candidates = shuffle(GATES).map((gate) => ({ gate, end: applyGate(start, STANDARD_GATES[gate]) }));
  const moves = candidates.filter(({ end }) => fidelity(start, end) < .94);
  const { gate: answer, end } = moves.find(({ gate }) => gate !== lastAnswer) ?? moves[0];
  // Different matrices can agree on one qubit. Exclude every equivalent answer.
  const others = candidates.filter((choice) => fidelity(end, choice.end) < .999).slice(0, 3);
  return {
    start, answer, end, target: blochVector(end),
    choices: shuffle([answer, ...others.map(({ gate }) => gate)]),
  };
}
