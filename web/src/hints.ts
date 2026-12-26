import { evaluatePuzzle, gateFidelityForSequence, isPuzzleSolved, type Puzzle } from "./quantum";

// Return only the missing gates. An empty suffix means the draft needs a run,
// while null means the player must change a gate before we can help.
export function hintContinuation(puzzle: Puzzle, draft: string[], epsilon: number): string[] | null {
  const { allowedGates = [], gateLimit, solution } = puzzle;
  const allowed = (gate: string) => allowedGates.includes(gate);
  if (puzzle.kind === "sandbox" || draft.length > gateLimit || !draft.every(allowed)) return null;

  // Keep a verified reference route on ties. Robust puzzles require the full
  // pulse count, so there can never be a shorter route in that case.
  const followsReference = draft.every((gate, i) => gate === solution[i]);
  const reference = followsReference && solution.length <= gateLimit && solution.every(allowed)
    && isPuzzleSolved(puzzle, evaluatePuzzle(puzzle, solution, epsilon).fidelity, solution.length)
    ? solution.slice(draft.length) : null;
  if (reference && puzzle.robust) return reference;

  // Breadth first, so repeated purchases never require unnecessary gates.
  const limit = reference ? solution.length - 1 : gateLimit;
  const seen = new Set<string>();
  let layer = [draft];
  for (let length = draft.length; length <= limit; length++) {
    const next: string[][] = [];
    for (const gates of layer) {
      if (!puzzle.robust || length === gateLimit) {
        if (puzzle.kind === "gate-design") {
          // Use RUN's full trace overlap without computing per-probe readouts.
          const fidelity = gateFidelityForSequence(gates, puzzle.targetOperation ?? solution, puzzle.robust ? epsilon : 0);
          if (isPuzzleSolved(puzzle, fidelity, length)) return gates.slice(draft.length);
        } else {
          const result = evaluatePuzzle(puzzle, gates, epsilon);
          if (isPuzzleSolved(puzzle, result.fidelity, length)) return gates.slice(draft.length);
          if (length === limit) continue;
          // Equivalent states have the same continuations up to global phase.
          // Round only for pruning, never for deciding whether a route passes.
          const key = result.cases.flatMap(probe => probe.finalBloch.map(v => Math.round(v * 1e10))).join(",");
          if (seen.has(key)) continue;
          seen.add(key);
        }
      }
      if (length < limit) {
        for (const gate of allowedGates) next.push([...gates, gate]);
      }
    }
    layer = next;
  }
  return reference;
}
