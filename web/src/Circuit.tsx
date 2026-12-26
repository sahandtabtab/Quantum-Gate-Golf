import { Tex, prose } from "./Tex";
import { useRef, useState } from "react";
import { ExportPython } from "./ExportPython";
import { makeChallenge } from "./challenge";
import { Icon } from "./Icon";
import { gateDescriptionForName, gateForName, isCustomRotationGate, type Puzzle } from "./quantum";
import { describeTurn, gateFamily, isPulseGate, plainMathText, renderGateSymbol, gateSymbolText } from "./notation";

type CircuitProps = {
  draft: string[];
  played: string[];
  limit: number;
  start: string;
  end: string;
  running: boolean;
  active: number | null;
  edit: (updater: (current: string[]) => string[]) => void;
  selection: number | null;
  select: (index: number) => void;
  canUndo: boolean;
  undo: () => void;
  redo?: () => void;
  reset: () => void;
  run: () => void;
  replay: () => void;
  click: () => void;
  palette: React.ReactNode;
};

const windowSize = 8;

export function Circuit({ draft, played, limit, start, end, running, active, selection, select, edit, canUndo, undo, redo, reset, run, replay, click, palette }: CircuitProps) {
  const [dragged, drag] = useState<number | null>(null);
  const gates = running ? played : draft;
  const last = gates.length - 1;
  const focus = Math.min(last, active ?? selection ?? last);
  const selected = gates[focus];
  const offset = Math.floor(Math.max(0, focus) / windowSize) * windowSize;
  const slice = gates.slice(offset, offset + windowSize);
  const name = selected ? plainMathText(gateSymbolText(selected)) : "";
  const more = offset + windowSize < gates.length;

  function move(from: number, to: number) {
    if (from < 0 || to < 0 || from > last || to > last || from === to) return;
    click();
    edit((current) => {
      const next = [...current];
      const [gate] = next.splice(from, 1);
      next.splice(to, 0, gate);
      return next;
    });
    select(to);
  }

  return (
    <section className="circuitPanel" aria-label="Draft quantum circuit">
      <div className="editor">
      <div className="row spread">
        <h2><Icon name="circuit" />Circuit <small>{gates.length}/{limit}</small></h2>
        <div className="row">
          <button className="textButton" onClick={undo} disabled={!canUndo || running} title="Undo (Backspace)"><Icon name="undo" size={16} /> Undo</button>
          {redo && <button className="textButton" aria-label="Redo" onClick={redo} disabled={running} title="Redo (Ctrl+Shift+Z)"><Icon name="redo" size={16} /></button>}
          <button className="textButton" onClick={reset} disabled={(!draft.length && !played.length) || running}><Icon name="reset" size={16} /> Reset</button>
        </div>
      </div>
      <div className={`circuitBoard ${slice.length >= 6 ? "dense" : ""}`}>
        {offset ? (
          <button className="pageWire" disabled={running} aria-label="Previous gates" onClick={() => select(offset - 1)}><Icon name="left" size={16} /></button>
        ) : <span className="ket">{prose(start)}</span>}
        <div className="circuitWire" aria-label="Current gate sequence">
          {!gates.length && <span className="wireEmpty">Choose a gate</span>}
          {slice.map((gate, i) => {
            const index = i + offset;
            return (
              <button
                key={index + gate}
                title={gateDescriptionForName(gate)}
                className={"wireGate " + gateFamily(gate) + (isPulseGate(gate) ? " pulse" : "")}
                aria-label={`Gate ${index + 1}: ${plainMathText(gateSymbolText(gate))}`}
                aria-pressed={index === focus}
                disabled={running}
                draggable={!running && gates.length > 1}
                onClick={() => { click(); select(index); }}
                onDragStart={(event) => {
                  drag(index);
                  event.dataTransfer.setData("text/plain", String(index));
                  event.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(event) => event.preventDefault()}
                onDragEnd={() => drag(null)}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragged !== null) move(dragged, index);
                  drag(null);
                }}
              >
                <span>{isCustomRotationGate(gate) && slice.length > 3 ? <Tex>R_n</Tex> : renderGateSymbol(gate, true)}</span>
              </button>
            );
          })}
        </div>
        {more ? (
          <button className="pageWire" disabled={running} aria-label="More gates" onClick={() => select(offset + windowSize)}><Icon name="right" size={16} /></button>
        ) : <span className="ket">{prose(end)}</span>}
      </div>
      {selected && !running ? (
        <div className="row spread editBar">
          <span>{focus + 1}. {prose(describeTurn(selected))}</span>
          <div className="row">
            <button aria-label={`Move ${name} left`} disabled={!focus} onClick={() => move(focus, focus - 1)}><Icon name="left" size={16} /></button>
            <button aria-label={`Move ${name} right`} disabled={focus === last} onClick={() => move(focus, focus + 1)}><Icon name="right" size={16} /></button>
            <button aria-label={`Remove ${name}`} onClick={() => { click(); edit((current) => current.filter((_, i) => i !== focus)); }}><Icon name="close" size={16} /></button>
          </div>
        </div>
      ) : (
        <div className="editBar empty">{running && selected ? prose(describeTurn(selected)) : <span className="wireHint">Gates run from left to right</span>}</div>
      )}
      </div>
      {palette}
      <div className="runActions">
        <button className="primaryButton" aria-label="RUN" onClick={run} disabled={!draft.length || running} title="Run circuit (R)">
          <Icon name={running ? "pulse" : "play"} />{running ? `Gate ${focus + 1} / ${gates.length}` : "RUN"}
        </button>
        <button className="quiet" onClick={replay} disabled={!played.length || running} title="Replay the last run"><Icon name="replay" size={18} />Replay</button>
      </div>
    </section>
  );
}

export type Preparation = { theta: string; phi: string; mode: "single" | "trio" };
type SavedCircuit = { name: string; gates: string[]; start?: Preparation };
const libraryKey = "qubit-golf-circuits:";

type LibraryProps = {
  puzzle: Puzzle;
  draft: string[];
  running: boolean;
  start?: Preparation;
  allowed: Set<string>;
  restore: (saved: SavedCircuit) => void;
  compare: (gates: string[]) => void;
};

// Keep entries with the puzzle they were made for, so loading a circuit
// always respects that level's gate set and cap.
function readCircuits({ puzzle, allowed, start }: LibraryProps): SavedCircuit[] {
  try {
    const entries: SavedCircuit[] = JSON.parse(localStorage.getItem(libraryKey + puzzle.id) ?? "[]");
    return entries.filter((entry) =>
      typeof entry?.name === "string" && Array.isArray(entry.gates) && entry.gates.length > 0 &&
      entry.gates.length <= puzzle.gateLimit && entry.gates.every(gate =>
        typeof gate === "string" && (allowed.has(gate) || (start && isCustomRotationGate(gate) && gateForName(gate)))) &&
      (!start || (entry.start && ["single", "trio"].includes(entry.start.mode) &&
        typeof entry.start.theta === "string" && typeof entry.start.phi === "string")));
  } catch { return []; }
}

export function CircuitLibrary(props: LibraryProps) {
  const { puzzle, draft, start, restore, compare, running } = props;
  const [circuits, setCircuits] = useState(() => readCircuits(props));
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  function store(next: SavedCircuit[]) {
    setCircuits(next);
    try {
      localStorage.setItem(libraryKey + puzzle.id, JSON.stringify(next));
      setError(false);
    } catch { setError(true); }
  }
  function close() { dialog.current?.close(); }
  return (
    <>
      <button className="tool libraryButton" disabled={running} title="Save and compare circuits" aria-label="Circuit library"
        onClick={() => { setOpen(true); dialog.current?.showModal(); }}>
        <svg viewBox="0 0 24 24" height="19" width="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
          <path d="M5 3h14v18l-7-4.5L5 21z" />
        </svg>
      </button>
      <dialog className="sheet library" ref={dialog} aria-label="Circuit library" onClose={() => setOpen(false)}
        onClick={e => { if (e.target === e.currentTarget) close(); }}>
        {open && <div className="sheetContent">
          <div className="row spread">
            <h2>Circuit library</h2>
            <button className="tool" aria-label="Close library" onClick={close}><Icon name="close" /></button>
          </div>
          <p>Save drafts for {puzzle.title} on this device. Compare overlays a saved path on the sphere.</p>
          <form onSubmit={event => {
            event.preventDefault();
            if (!draft.length) return;
            store([{ name: name.trim() || "Circuit " + (circuits.length + 1), gates: draft, start }, ...circuits]);
            setName("");
          }}>
            <input maxLength={42} value={name} onChange={event => setName(event.target.value)} aria-label="Circuit name" placeholder="Name this draft" />
            <button className="primaryButton" disabled={!draft.length}>Save draft</button>
          </form>
          <div className="libraryActions">
            <ExportPython puzzle={puzzle} gates={draft} />
            {start && <ChallengeLink gates={draft} puzzle={puzzle} close={close} />}
          </div>
          {error && <p role="alert">Storage unavailable. Changes will last until you leave this level.</p>}
          {!circuits.length && <p>No saved circuits yet.</p>}
          {circuits.map((entry, index) => (
            <article key={index}>
              <div className="row spread">
                <strong>{entry.name}</strong>
                <button aria-label={"Delete " + entry.name} className="textButton" onClick={() => store(circuits.filter((_, i) => index !== i))}><Icon name="close" size={16} /></button>
              </div>
              <div className="previewWire">
                {entry.gates.map((gate, i) => <span className={gateFamily(gate)} key={i} title={describeTurn(gate)}>{renderGateSymbol(gate)}</span>)}
              </div>
              <div className="row spread">
                {entry.start && <small>{entry.start.mode === "trio" ? "Three probes" : <Tex>{`θ ${entry.start.theta}°, ϕ ${entry.start.phi}°`}</Tex>}</small>}
                <div className="row">
                  <button className="quiet" onClick={() => { restore(entry); close(); }}>Load draft</button>
                  <button className="quiet" onClick={() => { compare(entry.gates); close(); }}>Compare</button>
                </div>
              </div>
            </article>
          ))}
          {start && circuits.length > 0 && <p>Load restores the saved input. Compare uses your current input.</p>}
        </div>}
      </dialog>
    </>
  );
}

function ChallengeLink({puzzle,gates,close}:{puzzle:Puzzle;gates:string[];close:()=>void}) {
  const [shown,show] = useState(false);
  const [copied,setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const hash = makeChallenge(puzzle,gates);
  const offline = location.protocol === "file:";
  const url = (offline ? "" : location.href.split("#")[0]) + hash;
  return (
    <>
      <button className="quiet" disabled={!gates.length} aria-expanded={shown}
        onClick={()=>show(!shown)}>Create challenge</button>
      {shown && (hash ?
        <div className="challengeShare">
          <p>Can a friend match this {puzzle.cases?.length===3?"rotation":"state"} in {gates.length} gate{gates.length===1?"":"s"}? {offline ? "Append this code to the end of the game address to play on another device." : "The link includes the goal and limit. Your circuit stays private."}</p>
          <input ref={field} aria-label={offline ? "Challenge code" : "Challenge link"} readOnly onFocus={e=>e.target.select()} value={url}/>
          <div className="row">
            <button className="primaryButton" onClick={async()=>{
              try { await navigator.clipboard.writeText(url); setCopied(true); }
              catch { field.current?.focus(); field.current?.select(); }
            }}>{copied ? "Copied" : offline ? "Copy code" : "Copy link"}</button>
            <button className="quiet" onClick={()=>{close();location.hash=hash;}}>Pass &amp; play</button>
          </div>
        </div> :
        <p>Use standard gates for a challenge so the other player can reach the target with the same tools.</p>)}
    </>
  );
}
