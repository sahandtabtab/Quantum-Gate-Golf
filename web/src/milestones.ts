import { puzzleModeFor, type PuzzleMode } from "./campaign";
import { EXPERIMENTS, type ExperimentMode } from "./dynamics";
import { PAIR_PUZZLES } from "./pairs";
import { PUZZLES } from "./quantum";

export type LabRecords = Record<string, { solved: boolean; score: number }>;
export type LabBook = {
  records: LabRecords;
  record: (records: LabRecords, id: string) => void;
};

export const LAB_LEVELS = [...PAIR_PUZZLES, ...EXPERIMENTS];
export const LEVEL_COUNT = PUZZLES.length + LAB_LEVELS.length;
type Topic = PuzzleMode | ExperimentMode | "pairs";
export const distinctions: Record<Topic, string> = {
  "state-transfer": "Single-qubit controller",
  "unitary-design": "Unitary designer",
  "robust-gate-design": "Robust gate designer",
  pairs: "Two-qubit controller",
  interference: "Interference specialist",
  ensemble: "Ensemble controller",
  echo: "Spin echo specialist",
  open: "Open systems specialist",
  control: "Pulse designer",
};
const topics = new Map<string, Topic>();
for (const level of PUZZLES) topics.set(level.id, puzzleModeFor(level));
for (const level of LAB_LEVELS) topics.set(level.id, "mode" in level ? level.mode : "pairs");

// Evaluate the transition before saving the clear. No separate reward flags
// to migrate, and clearing a level again can never repeat its celebration.
export function milestoneFor(id: string, records: Record<string, {solved: boolean}>) {
  const topic = topics.get(id);
  if (!topic || records[id]?.solved) return;
  const remaining = [...topics.keys()].filter(key => key !== id && !records[key]?.solved);
  if (!remaining.length) return "complete";
  if (remaining.every(key => topics.get(key) !== topic)) return distinctions[topic];
  const first = ["plus_x", "plus_y", "minus_x"];
  if (first.includes(id) && first.every(key => !remaining.includes(key))) return "Equatorial state preparation";
}
