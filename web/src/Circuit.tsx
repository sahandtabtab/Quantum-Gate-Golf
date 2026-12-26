import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { gateDescriptionForName, isCustomRotationGate } from "./quantum";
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
  undo: () => void;
  reset: () => void;
  run: () => void;
  replay: () => void;
  click: () => void;
};

const windowSize = 8;

export function Circuit({ draft, played, limit, start, end, running, active, edit, undo, reset, run, replay, click }: CircuitProps) {
  const [selection, select] = useState<number | null>(null);
  const [dragged, drag] = useState<number | null>(null);
  const gates = running ? played : draft;
  const last = gates.length - 1;
  const focus = Math.min(last, active ?? selection ?? last);
  const selected = gates[focus];
  const offset = Math.floor(Math.max(0, focus) / windowSize) * windowSize;
  const slice = gates.slice(offset, offset + windowSize);
  const name = selected ? plainMathText(gateSymbolText(selected)) : "";
  const more = offset + windowSize < gates.length;

  useEffect(() => { select(null); }, [draft.length]);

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
      <div className="row spread">
        <h2><Icon name="circuit" />Circuit <small>{gates.length}/{limit}</small></h2>
        <div className="row">
          <button className="textButton" onClick={undo} disabled={!draft.length || running} title="Undo (Backspace)"><Icon name="undo" size={16} /> Undo</button>
          <button className="textButton" onClick={reset} disabled={(!draft.length && !played.length) || running}><Icon name="reset" size={16} /> Reset</button>
        </div>
      </div>
      <div className={`circuitBoard ${slice.length >= 6 ? "dense" : ""}`}>
        {offset ? (
          <button className="pageWire" disabled={running} aria-label="Previous gates" onClick={() => select(offset - 1)}><Icon name="left" size={16} /></button>
        ) : <span className="ket">{start}</span>}
        <div className="circuitWire" aria-label="Current gate sequence">
          {!gates.length && <span className="wireEmpty">Choose a gate below</span>}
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
                <span>{isCustomRotationGate(gate) && slice.length > 3 ? <>R<sub>n</sub></> : renderGateSymbol(gate)}</span>
              </button>
            );
          })}
        </div>
        {more ? (
          <button className="pageWire" disabled={running} aria-label="More gates" onClick={() => select(offset + windowSize)}><Icon name="right" size={16} /></button>
        ) : <span className="ket">{end}</span>}
      </div>
      {selected && !running ? (
        <div className="row spread editBar">
          <span>{focus + 1}. {describeTurn(selected)}</span>
          <div className="row">
            <button aria-label={`Move ${name} left`} disabled={!focus} onClick={() => move(focus, focus - 1)}><Icon name="left" size={16} /></button>
            <button aria-label={`Move ${name} right`} disabled={focus === last} onClick={() => move(focus, focus + 1)}><Icon name="right" size={16} /></button>
            <button aria-label={`Remove ${name}`} onClick={() => { click(); edit((current) => current.filter((_, i) => i !== focus)); }}><Icon name="close" size={16} /></button>
          </div>
        </div>
      ) : (
        <div className="editBar empty">{running && selected ? describeTurn(selected) : "Gates run from left to right"}</div>
      )}
      <div className="runActions">
        <button className="primaryButton" aria-label="RUN" onClick={run} disabled={!draft.length || running} title="Run circuit (R)">
          <Icon name={running ? "pulse" : "play"} />{running ? `Gate ${focus + 1} / ${gates.length}` : "RUN"}
        </button>
        <button className="quiet" onClick={replay} disabled={!played.length || running} title="Replay the last run"><Icon name="replay" size={18} />Replay</button>
      </div>
    </section>
  );
}
