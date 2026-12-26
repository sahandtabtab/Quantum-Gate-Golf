import { PUZZLES, type Puzzle } from "./quantum";

const PROGRESS_STORAGE_KEY = "quantum-gate-golf-progress-v1";
export const RANK_XP = 250;
export const HINT_COST = 220;

export type LevelRecord = {
  solved: boolean;
  bestScore: number;
  bestGates: number;
  xpAwarded: number;
  xpSpent: number;
};

export type ProgressState = Record<string, LevelRecord>;

export type PuzzleMode = "state-transfer" | "unitary-design" | "robust-gate-design";

export function puzzleModeFor(puzzle: Puzzle): PuzzleMode {
  if (puzzle.robust) {
    return "robust-gate-design";
  }

  return puzzle.kind === "gate-design" ? "unitary-design" : "state-transfer";
}

export function puzzlesForMode(mode: PuzzleMode): Puzzle[] {
  return PUZZLES.filter((item) => puzzleModeFor(item) === mode);
}

export function completedCountForMode(mode: PuzzleMode, progress: ProgressState): number {
  return puzzlesForMode(mode).filter((item) => progress[item.id]?.solved).length;
}

export function unlockedIndexForMode(mode: PuzzleMode, progress: ProgressState): number {
  const modePuzzles = puzzlesForMode(mode);
  const firstUnsolved = modePuzzles.findIndex((item) => !progress[item.id]?.solved);
  return firstUnsolved === -1 ? modePuzzles.length - 1 : firstUnsolved;
}

export function nextPuzzleForMode(mode: PuzzleMode, progress: ProgressState): Puzzle {
  const modePuzzles = puzzlesForMode(mode);
  return modePuzzles.find((item) => !progress[item.id]?.solved) ?? modePuzzles[0];
}

export function modeTitle(mode: PuzzleMode): string {
  if (mode === "state-transfer") {
    return "State-to-state transfer";
  }

  if (mode === "unitary-design") {
    return "Unitary design";
  }

  return "Robust gate design";
}

export function isPuzzleUnlocked(puzzleId: string, progress: ProgressState): boolean {
  const selectedPuzzle = PUZZLES.find((item) => item.id === puzzleId);
  if (!selectedPuzzle) {
    return false;
  }

  const mode = puzzleModeFor(selectedPuzzle);
  const modePuzzles = puzzlesForMode(mode);
  const modeIndex = modePuzzles.findIndex((item) => item.id === puzzleId);
  return modeIndex >= 0 && modeIndex <= unlockedIndexForMode(mode, progress);
}

export function allLevelsSolvedAfterRun(progress: ProgressState, solvedPuzzleId: string): boolean {
  return PUZZLES.every((item) => item.id === solvedPuzzleId || progress[item.id]?.solved);
}

export function runCompletesWholeGame(progress: ProgressState, solvedPuzzleId: string): boolean {
  return !progress[solvedPuzzleId]?.solved && allLevelsSolvedAfterRun(progress, solvedPuzzleId);
}

export function xpForPuzzle(puzzle: Puzzle, gateCount: number): number {
  const efficiencyBonus = Math.max(0, puzzle.gateLimit - gateCount) * 12;
  return 80 + puzzle.gateLimit * 35 + efficiencyBonus;
}

export function loadProgress(): ProgressState {
  if (typeof window === "undefined") {
    return {};
  }

  try {
    const rawProgress = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!rawProgress) {
      return {};
    }

    const parsed = JSON.parse(rawProgress) as ProgressState;
    return sanitizeProgress(parsed);
  } catch {
    return {};
  }
}

export function saveProgress(progress: ProgressState) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage can be disabled. Keep playing with this session's in-memory progress.
  }
}

export function sanitizeProgress(progress: ProgressState): ProgressState {
  const validIds = new Set(PUZZLES.map((item) => item.id));
  const sanitized: ProgressState = {};

  for (const [id, record] of Object.entries(progress)) {
    if (!validIds.has(id) || !record) {
      continue;
    }

    const solved = Boolean(record.solved);
    const xpSpent = Math.max(0, numberOrZero(record.xpSpent));

    if (!solved && xpSpent === 0) {
      continue;
    }

    sanitized[id] = {
      solved,
      bestScore: solved ? numberOrZero(record.bestScore) : 0,
      bestGates: solved ? Math.max(0, numberOrZero(record.bestGates)) : 0,
      xpAwarded: solved ? numberOrZero(record.xpAwarded) : 0,
      xpSpent,
    };
  }

  return sanitized;
}

export function numberOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

export function recordWin(existing: LevelRecord | undefined, puzzle: Puzzle, gateCount: number, score: number): LevelRecord {
  // Buying a hint creates a record before the first solve. Its zeroes are placeholders.
  const bestGates = existing?.solved && existing.bestGates > 0 ? Math.min(existing.bestGates, gateCount) : gateCount;
  return {
    solved: true,
    bestScore: Math.max(existing?.bestScore ?? 0, score),
    bestGates,
    xpAwarded: existing?.xpAwarded || xpForPuzzle(puzzle, bestGates),
    xpSpent: existing?.xpSpent ?? 0,
  };
}
