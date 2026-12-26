import { Tex, prose } from "./Tex";
import { useEffect, useMemo, useRef, useState } from "react";
import { Review, gatesAt } from "./Analysis";
import { Icon } from "./Icon";
import { describeTurn, renderGateSymbol } from "./notation";
import {
  PROBE_INPUTS, blochVector, compareCircuits, directionLabel, fidelity, sequenceStates, type QubitState,
} from "./quantum";
import Scene from "./Scene";

type Paths = {
  played: string[];
  pinned: string[];
  step: number;
  epsilon: number;
  input?: QubitState;
};

function percent(match: number) {
  // Preserve the distinction between a very close match and agreement.
  if (match > 1 - 1e-12) return "100%";
  if (match < 1e-12) return "0%";
  if (match > .999) return ">99.9%";
  if (match < .001) return "<0.1%";
  return Number((match * 100).toFixed(1)) + "%";
}

export function ComparePaths({ moving, ...paths }: Paths & { moving: boolean }) {
  const [open, setOpen] = useState(false);
  const { played, pinned, step, epsilon, input } = paths;
  const comparison = compareCircuits(gatesAt(played, step), pinned, epsilon);
  return <>
    <button className="comparePaths" aria-haspopup="dialog" aria-label="Compare paths" aria-describedby="pinMatches"
      onClick={() => setOpen(true)} disabled={moving}>
      <span>{moving ? "Pause to compare" : "Compare paths"} <Icon name="right" size={15} /></span>
      <span id="pinMatches">
        {input && <span>State <b>{percent(comparison.probe(input).stateMatch)}</b></span>}
        <span>Gate <b>{percent(comparison.gateMatch)}</b></span>
      </span>
    </button>
    {open && <PathInspector {...paths} close={() => setOpen(false)} />}
  </>;
}

// The inspector owns its probe and playhead. Exploring another input must
// leave the player's preparation, edits and any pending score untouched.
function PathInspector({ played, pinned, step: initialStep, epsilon, input, close }: Paths & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(initialStep);
  const initial = input ? PROBE_INPUTS.findIndex(state => fidelity(state, input) > 1 - 1e-12) : 0;
  const inputs = input && initial < 0 ? [...PROBE_INPUTS, input] : PROBE_INPUTS;
  const [index, select] = useState(initial < 0 ? inputs.length - 1 : initial);
  const start = inputs[index];
  const trail = useMemo(() => sequenceStates(played, start, epsilon).map(blochVector), [played, start, epsilon]);
  const ghost = useMemo(() => [sequenceStates(pinned, start, epsilon).map(blochVector)], [pinned, start, epsilon]);
  const comparison = compareCircuits(gatesAt(played, step), pinned, epsilon);
  const probes = inputs.map((state, i) => ({
    label: i < PROBE_INPUTS.length ? directionLabel(state) : "Start", ...comparison.probe(state),
  }));
  const selected = probes[index];

  function explain() {
    if (step === played.length && played.length === pinned.length && played.every((g, i) => g === pinned[i])) {
      return "Both paths use the same gates. Run a different circuit to compare.";
    }
    if (comparison.gateMatch > 1 - 1e-12) return "The rotations agree on every input up to global phase.";
    if (selected.stateMatch > 1 - 1e-12) {
      const weakest = probes.reduce((a, b) => a.stateMatch <= b.stateMatch + 1e-12 ? a : b);
      return `Same state here. Try ${weakest.label} to see the difference.`;
    }
    if (selected.stateMatch < 1e-12) return "The outputs are orthogonal, at opposite points on the sphere.";
    return "State match tests one input. Gate match covers the whole sphere.";
  }

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="sheet pathInspector" aria-labelledby="pathsTitle" onClose={close}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="sheetContent">
        <div className="row spread">
          <h2 id="pathsTitle">Compare paths</h2>
          <button className="tool" aria-label="Close comparison" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        <div className="pathGrid">
          <div className="pathSphere">
            <Scene keyVectors={trail} gateSequence={played} gateErrorEpsilon={epsilon} reviewStep={step}
              ghostSequence={pinned} ghostVectors={ghost} targetVector={ghost[0].at(-1)!}
              replayNonce={index} resetView={0} speed={1} solved={false}
              onGate={() => {}} onAnimationNearEnd={() => {}} onAnimationComplete={() => {}} />
          </div>
          <div className="pathResults">
            <div className="row spread"><h3>Gate match</h3><strong>{percent(comparison.gateMatch)}</strong></div>
            <h3>State match by input</h3>
            <div className="switches" role="group" aria-label="Comparison input">
              {probes.map(({ label, stateMatch }, i) => (
                <button key={label} aria-pressed={index === i} onClick={() => select(i)}>
                  {prose(label)}<small>{percent(stateMatch)}</small>
                </button>
              ))}
            </div>
            <PathOutput label="Pinned" gates={pinned} state={selected.reference} epsilon={epsilon} />
            <PathOutput label="Run" gates={played} state={selected.current} epsilon={epsilon} step={step} />
            <p aria-live="polite">{explain()}</p>
          </div>
        </div>
        <Review gates={played} step={step} running={false} paused={false} setStep={setStep} epsilon={epsilon} />
      </div>
    </dialog>
  );
}

function PathOutput({ label, gates, state, epsilon, step }: {
  label: string; gates: string[]; state: QubitState; epsilon: number; step?: number;
}) {
  const output = directionLabel(state);
  return (
    <div className="pathOutput">
      <span>{label}</span>
      <span title={gates.map(gate => describeTurn(gate, epsilon)).join(" → ")}>
        {gates.length > 6 ? gates.length + " gates" : gates.map((gate, i) => (
          <span key={i} className={step !== undefined && i >= step ? "pending" : ""}>
            {renderGateSymbol(gate)}
          </span>
        ))}
      </span>
      <b title={output.startsWith("(") ? "Bloch vector (x, y, z)" : undefined}><Tex>{output}</Tex></b>
    </div>
  );
}
