import { useState } from "react";

type Snapshot = { gates: string[]; selection: number | null };
type Draft = Snapshot & { past: Snapshot[]; future: Snapshot[] };
const initial: Draft = { gates: [], selection: null, past: [], future: [] };
const snapshot = ({ gates, selection }: Draft) => ({ gates, selection });

// Only edits to the wire enter history. Shot playback, scores and paid hints
// have independent lifetimes. Editing after Undo starts a new branch.
export function useCircuitDraft() {
  const [draft, set] = useState(initial);

  function edit(update: (gates: string[]) => string[], selection: number | null = null) {
    set(prev => {
      const gates = update(prev.gates);
      if (gates.length === prev.gates.length && gates.every((g, i) => g === prev.gates[i])) {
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
