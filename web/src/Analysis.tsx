import { Measurement } from "./Experiments";
import { Icon } from "./Icon";
import { describeTurn, renderGateSymbol } from "./notation";
import { customRotationGateName, evaluatePuzzle, formatAngles, formatState, gateRotation, type PuzzleResult, type Puzzle, type QubitState } from "./quantum";

type AnalysisProps = {
  puzzle: Puzzle;
  result: PuzzleResult;
  probes: boolean;
  focusedProbe?: number;
  moving: boolean;
  unitary: string | null;
  step: number;
  expansion?: React.ReactNode;
  show: boolean;
};

function probeMatch(fidelity: number) {
  return (100 * fidelity).toFixed(1) + "%";
}

export function ProbePicker({ cases, focused, select, show }: {
  cases: PuzzleResult["cases"];
  focused?: number;
  select: (index?: number) => void;
  show: boolean;
}) {
  const probe = focused === undefined ? null : cases[focused];
  return <>
    <div className="probePicker" role="group" aria-label="Probe targets">
      {cases.map(({ label, startLabel, targetLabel }, i) => (
        <button key={label} aria-label={`Show target for ${startLabel} probe`} aria-pressed={i === focused}
          aria-describedby={i === focused ? "probeGuide" : undefined}
          title={i === focused ? "Show all paths" : `${startLabel} → ${targetLabel}`}
          onClick={() => select(i === focused ? undefined : i)}>
          <i className="dot" />{startLabel}
        </button>
      ))}
    </div>
    <p className="probeGuide" id="probeGuide">
      {probe ? <>
        <span>Target <b>{probe.targetLabel}</b></span>
        {show && <span>{probeMatch(probe.fidelity)} match</span>}
      </> : "Select a probe to see its target."}
    </p>
  </>;
}

export function Analysis({ puzzle, result, probes, focusedProbe, moving, unitary, step, expansion, show }: AnalysisProps) {
  const sandbox = puzzle.kind === "sandbox";
  const threshold = puzzle.successThreshold ?? .999;
  return (
    <section className="details">
      <div className="row spread">
        <h2><Icon name="pulse" />Readout</h2>
        <small>{!step ? "Initial" : Number.isInteger(step) ? "After gate " + step : "During gate " + Math.ceil(step)}</small>
      </div>
      <dl>
        {unitary && (
          <>
            <div><dt>Target unitary</dt><dd>{unitary}</dd></div>
            <div><dt>Gate fidelity</dt><dd>{show ? (100 * result.fidelity).toFixed(2) + "%" : "—"}</dd></div>
          </>
        )}
        {probes && sandbox && (
          <>
            <div><dt>Current</dt><dd>{step > 0 ? "3 probe outputs" : "Initial probes"}</dd></div>
            {result.cases.map((probe) => (
              <div className="probe" key={probe.label}>
                <dt><i className="dot" />{probe.label}</dt>
                <dd>{formatAngles(probe.finalBloch)}</dd>
              </div>
            ))}
          </>
        )}
        {!probes && (
          <>
            {!sandbox && <div className="anglePair"><dt>Target</dt><dd>{formatAngles(result.targetBloch)}</dd></div>}
            <div className="anglePair"><dt>Current</dt><dd>{formatAngles(result.finalBloch)}</dd></div>
            <div className="stateKet"><dt>State</dt><dd>{formatState(result.finalState)}</dd></div>
          </>
        )}
        {expansion && <div><dt>Fidelity expansion</dt><dd>{expansion}</dd></div>}
      </dl>
      {unitary && (
        <table className="probeTable" aria-label="Probe state fidelities">
          <thead>
            <tr>
              <th>Probe</th>
              <th>Target{result.cases.some(p => p.targetLabel.startsWith("(")) && " (x, y, z)"}</th>
              <th title="Squared overlap of this probe with its target">Match</th>
            </tr>
          </thead>
          <tbody>
            {result.cases.map((probe, i) => (
              <tr className="probe" key={probe.label} aria-current={focusedProbe === i}>
                <th scope="row"><i className="dot" />{probe.startLabel}</th>
                <td>{probe.targetLabel}</td>
                <td className={show && probe.fidelity >= threshold ? "pass" : ""}>{show ? probeMatch(probe.fidelity) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!probes && <>
        {!puzzle.robust && <Amplitudes state={result.finalState} />}
        <Measurement key={sandbox ? "sandbox" : "shot"} sandbox={sandbox} vector={result.finalBloch} moving={moving} />
      </>}
    </section>
  );
}

function Amplitudes({ state }: { state: QubitState }) {
  return (
    <div className="amplitudes" title="On each complex plane the real axis points right and the imaginary axis points up. Squaring the length gives the Z measurement probability.">
      {state.map(({ re, im }, i) => {
        const length = Math.hypot(re, im);
        const phase = Math.round(Math.atan2(im, re) * 180 / Math.PI);
        return (
          <div key={i} aria-label={`Amplitude of |${i}⟩. Magnitude ${length.toFixed(2)}. ` +
            (length < 1e-6 ? "Phase undefined." : `Phase ${phase} degrees.`)}>
            <svg viewBox="-25 -25 50 50" fill="none" stroke="currentColor" aria-hidden="true">
              <circle r="20" opacity=".33" />
              <path d="M-23 0h46M0-23v46" opacity=".33" />
              <line x2={20 * re} y2={-20 * im} strokeWidth="2" />
              <circle cx={20 * re} cy={-20 * im} r="2" fill="currentColor" />
            </svg>
            <div>|{i}⟩ phase<br /><strong>{length < 1e-6 ? "—" : phase + "°"}</strong></div>
          </div>
        );
      })}
    </div>
  );
}

// The animation clock is expressed in completed gates plus the fraction
// of this gate's physical rotation. Keep the sign and the entire pulse.
export function gatesAt(gates: string[], step: number) {
  const index = Math.floor(step);
  const prefix = gates.slice(0, index);
  if (step > index && gates[index]) {
    const { axis, angle } = gateRotation(gates[index]);
    prefix.push(customRotationGateName(axis, angle * (step - index) * 180 / Math.PI));
  }
  return prefix;
}

export function reviewResult(puzzle: Puzzle, gates: string[], step: number, epsilon: number) {
  const result = evaluatePuzzle(puzzle, gatesAt(gates, step), epsilon);
  const gate = gates[Math.floor(step)];
  if (Number.isInteger(step) || !["X", "Y", "Z", "H", "S", "T", "SDG", "TDG"].includes(gate)) return result;
  // These standard gates use the convention U = exp(iθ/2) R(θ).
  // Interpolate the global phase as well so the displayed amplitudes meet
  // the gate matrix continuously. Bloch vectors and fidelities are invariant.
  const phase = gateRotation(gate).angle * (step % 1) / 2;
  const c = Math.cos(phase), s = Math.sin(phase);
  const finalState = result.finalState.map(({ re, im }) => ({ re: c * re - s * im, im: s * re + c * im })) as QubitState;
  return { ...result, finalState };
}

export function Review({ gates, step, running, paused, togglePause, setStep, epsilon }: {
  gates: string[];
  step: number;
  running: boolean;
  paused: boolean;
  togglePause?: () => void;
  setStep: (step: number) => void;
  epsilon: number;
}) {
  const index = Math.ceil(step);
  const turn = gates[index - 1];
  const progress = step / gates.length * 100;
  const fraction = step - index + 1;
  const action = !paused ? "Pause" : step === gates.length ? "Finish" : "Resume";
  const finishing = running && !togglePause;
  const description = turn ? <span><b>{renderGateSymbol(turn)}</b> {describeTurn(turn, epsilon, fraction)}</span>
    : <span>Starting state</span>;
  return (
    <div className="review" aria-label="Shot review">
      {running ? (
        <button className="reviewLabel" onClick={togglePause} disabled={finishing}
          aria-label={action + " run"} aria-keyshortcuts="P" title={action + " run (P)"}>
          <small><Icon name={paused ? "play" : "pause"} size={14} />{action} · {index}/{gates.length}</small>
          {description}
        </button>
      ) : (
        <div className="reviewLabel">
          <small>Review · {index}/{gates.length}</small>
          {description}
        </div>
      )}
      <button aria-label="Previous step" disabled={!step || finishing} onClick={() => setStep(index - 1)}><Icon name="left" /></button>
      <div className="timeline" style={{ "--position": progress + "%", "--division": 100 / gates.length + "%" } as React.CSSProperties}>
        <input type="range" min="0" max={gates.length} step=".01" disabled={running && !paused}
          value={step} aria-label="Scrub last run"
          aria-valuetext={step ? `Gate ${index}, ${Math.round(fraction * 100)} percent complete` : "Starting state"}
          onChange={e => setStep(e.currentTarget.valueAsNumber)} />
      </div>
      <button aria-label="Next step" disabled={step === gates.length || finishing} onClick={() => setStep(Math.floor(step) + 1)}><Icon name="right" /></button>
    </div>
  );
}

// The coach explains the player's shot, without revealing the reference circuit.
export function lessonFor(puzzle: Puzzle, result: PuzzleResult, gates: string[], solved: boolean) {
  const { finalBloch: [x, y, z], targetBloch, cases } = result;
  if (puzzle.robust) {
    if (gates.length < puzzle.gateLimit) return "Use all " + puzzle.gateLimit + " pulses. Each turn overshoots by 10%.";
    if (!solved) return "Try changing the pulse axes. A turn about −x reverses the direction of an x pulse.";
    const ideal = evaluatePuzzle(puzzle, gates, 0).fidelity;
    return ideal < (puzzle.successThreshold ?? .999)
      ? `With ideal pulses, fidelity drops to ${(ideal * 100).toFixed(2)}%. Try ε = −0.1.`
      : "Your circuit also meets the target with ideal pulses. Try ε = −0.1.";
  }
  if (puzzle.kind === "gate-design") {
    if (solved) return "All three probes agree with the target rotation up to global phase.";
    const weakest = cases.reduce((a, b) => a.fidelity < b.fidelity ? a : b);
    const aligned = cases.find(probe => probe.fidelity > 1 - 1e-10);
    if (aligned) return `${aligned.startLabel} matches its target. Inspect ${weakest.startLabel} to see why the whole rotation misses.`;
    return `The ${weakest.startLabel} probe is furthest off. One matching arrow alone can hide a phase error.`;
  }
  if (solved) {
    if (puzzle.id === "plus_x") return "H put the qubit on the equator. Measuring in the Z basis now gives 0 or 1 with equal probability.";
    if (puzzle.id === "one") return "The south pole is |1⟩. A Z-basis measurement now gives 1 with certainty.";
    if (Math.abs(z) < 1e-6) return "All equator states give a 50/50 Z measurement. Their relative phases distinguish them.";
    return "The state matches the target up to a global phase, which doesn't move the arrow.";
  }
  if (Math.abs(z - 1) < 1e-6) return "You’re back at the north pole. Rotating around z there cannot change the direction of the arrow.";
  if (Math.abs(z + 1) < 1e-6) return "You reached |1⟩. The equator is halfway between the poles.";
  if (Math.abs(z - targetBloch[2]) < 1e-6) {
    const angle = Math.atan2(x * targetBloch[1] - y * targetBloch[0], x * targetBloch[0] + y * targetBloch[1]);
    return `Right tilt! The target is ${Math.round(angle * 180 / Math.PI)}° away around z. Phase gates change this angle.`;
  }
  return "Your tilt is off. A z rotation preserves height, so look for a turn around a different axis.";
}
