import { expect, test } from "@playwright/test";
import { recordWin, xpForPuzzle } from "../src/campaign";
import { dailyPuzzle, dailyWin, localDay } from "../src/daily";
import { PUZZLES, evaluatePuzzle, isPuzzleSolved } from "../src/quantum";

test("every campaign solution clears its actual challenge within the palette and gate cap", () => {
  for (const puzzle of PUZZLES) {
    const gates = puzzle.solution;
    expect(gates.every((gate) => puzzle.allowedGates?.includes(gate)), puzzle.id).toBe(true);
    expect(gates.length).toBeLessThanOrEqual(puzzle.gateLimit);
    const { fidelity } = evaluatePuzzle(puzzle, gates, puzzle.robust ? 0.1 : 0);
    expect(isPuzzleSolved(puzzle, fidelity, gates.length), puzzle.id).toBe(true);
  }
});

test("spending XP before solving preserves both the first award and the real gate count", () => {
  const puzzle = PUZZLES[1];
  const purchase = { solved: false, bestScore: 0, bestGates: 0, xpAwarded: 0, xpSpent: 220 };
  const win = recordWin(purchase, puzzle, 2, 1200);
  expect(win).toMatchObject({ bestGates: 2, xpAwarded: xpForPuzzle(puzzle, 2), xpSpent: 220 });
  expect(recordWin(win, puzzle, 2, 1200)).toEqual(win);
});

test("daily shots are repeatable, reachable and independent of campaign progress", () => {
  const today = localDay(new Date(2026, 11, 25));
  expect(dailyPuzzle(today)).toEqual(dailyPuzzle(today));
  const unique = new Set<string>();
  for (let day = today; day < today + 90; day++) {
    const puzzle = dailyPuzzle(day);
    const result = evaluatePuzzle(puzzle, puzzle.solution);
    expect(result.fidelity).toBeCloseTo(1, 10);
    expect(puzzle.solution.length).toBeLessThanOrEqual(puzzle.gateLimit);
    expect(puzzle.solution.every((gate) => puzzle.allowedGates?.includes(gate))).toBe(true);
    unique.add(result.targetBloch.map((n) => Math.round(n * 1e6)).join(","));
  }
  expect(unique.size).toBeGreaterThan(15);
  const win = dailyWin(null, today, 1200, 4);
  const replay = dailyWin(win, today, 1275, 3);
  expect(replay).toMatchObject({ streak: 1, bestGates: 3, bestScore: 1275 });
  expect(dailyWin(replay, today + 1, 1200, 5).streak).toBe(2);
  expect(dailyWin(replay, today + 2, 1200, 5).streak).toBe(1);
});
