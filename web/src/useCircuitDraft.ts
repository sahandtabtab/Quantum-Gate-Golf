import { useState } from "react";

type Snapshot<T> = { gates: T[]; selection: number | null };
type Draft<T> = Snapshot<T> & { past: Snapshot<T>[]; future: Snapshot<T>[] };
const snapshot = <T>({ gates, selection }: Draft<T>) => ({ gates, selection });

// Only edits to the wire enter history. Shot playback, scores and paid hints
// have independent lifetimes. Editing after Undo starts a new branch.
export function useCircuitDraft<T extends string = string>(preset: T[] = []) {
  const initial: Draft<T> = { gates: preset, selection: null, past: [], future: [] };
  const [draft, set] = useState(initial);

  function edit(update: (gates: T[]) => T[], selection: number | null = null, stroke?: "start" | "continue") {
    set(prev => {
      const gates = update(prev.gates);
      // A waveform stroke may start on an unchanged sample, then span many events.
      if (stroke === "continue") return { ...prev, gates, selection };
      if (!stroke && gates.length === prev.gates.length && gates.every((g, i) => g === prev.gates[i])) {
        return { ...prev, selection };
      }
      return { gates, selection, past: [...prev.past.slice(-63), snapshot(prev)], future: [] };
    });
  }

  function undo() {
    set(prev => {
      const prior = prev.past.at(-1);
      return prior ? { ...prior, past: prev.past.slice(0, -1), future: [...prev.future, snapshot(prev)] } : prev;
    });
  }

  function redo() {
    set(prev => {
      const next = prev.future.at(-1);
      return next ? { ...next, past: [...prev.past, snapshot(prev)], future: prev.future.slice(0, -1) } : prev;
    });
  }

  return {
    gates: draft.gates, selection: draft.selection, edit, undo, redo,
    canUndo: draft.past.length > 0, canRedo: draft.future.length > 0,
    select: (selection: number | null) => set(prev => ({ ...prev, selection })),
    clear: () => set(initial),
  };
}
