import { INITIAL_STATE, STANDARD_GATES, applyGate, blochVector, type Puzzle, type QubitState } from "./quantum";

const DAILY_KEY = "qubit-golf-daily-v1";
const DAY_MS = 86400000;
const PALETTES = [
  ["H", "T", "S", "X", "Z"],
  ["H", "TDG", "S", "Y", "SDG"],
  ["H", "TDG", "T", "X", "SDG"],
  ["H", "T", "SDG", "Z", "Y"],
];

export type DailyRecord = { day: number; streak: number; bestScore: number; bestGates: number };

export function localDay(now = new Date()) {
  // Count calendar days regardless of daylight saving time.
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS;
}

export function dayLabel(day: number) {
  return new Date(day * DAY_MS).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
}

type Route = { state: QubitState; gates: string[] };

function stateKey(state: QubitState) {
  return blochVector(state).map((v) => Math.round(v * 1e8)).join(",");
}

export function dailyPuzzle(day: number): Puzzle {
  const palette = PALETTES[day % PALETTES.length];
  let layer: Route[] = [{ state: INITIAL_STATE, gates: [] }];
  const seen = new Set([stateKey(INITIAL_STATE)]);
  // Explore one gate at a time so the chosen target is reachable and has no trivial shortcut.
  const depth = 3 + Math.floor(day / PALETTES.length) % 3;
  for (let i = 0; i < depth; i++) {
    const next: Route[] = [];
    for (const route of layer) {
      for (const gate of palette) {
        const state = applyGate(route.state, STANDARD_GATES[gate]);
        const key = stateKey(state);
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ state, gates: [...route.gates, gate] });
      }
    }
    layer = next;
  }
  const index = (Math.imul(day, 2654435761) >>> 0) % layer.length;
  const target = layer[index];
  return {
    id: "daily-" + day, title: "Daily shot", targetState: target.state,
    solution: target.gates, gateLimit: depth + 1, allowedGates: palette,
    gateSetLabel: dayLabel(day),
  };
}

export function dailyWin(previous: DailyRecord | null, day: number, score: number, gates: number): DailyRecord {
  if (previous?.day === day) {
    return { ...previous, bestScore: Math.max(previous.bestScore, score), bestGates: Math.min(previous.bestGates, gates) };
  }
  const streak = previous?.day === day - 1 ? previous.streak + 1 : 1;
  return { day, streak, bestScore: score, bestGates: gates };
}

export function loadDaily(): DailyRecord | null {
  try {
    const value: DailyRecord = JSON.parse(localStorage.getItem(DAILY_KEY) ?? "null");
    return value && [value.day, value.streak, value.bestGates, value.bestScore].every(Number.isSafeInteger) ? value : null;
  } catch {
    return null;
  }
}

export function saveDaily(record: DailyRecord | null) {
  try {
    if (record) localStorage.setItem(DAILY_KEY, JSON.stringify(record));
    else localStorage.removeItem(DAILY_KEY);
  } catch {
    // Private browsing can restrict persistent storage.
  }
}
