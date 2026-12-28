import { Tex, prose, Unitary } from "./Tex";
import { memo } from "react";
import { Measurement } from "./Experiments";
import { Icon } from "./Icon";
import { describeTurn, renderGateSymbol, turnParts } from "./notation";
import { customRotationGateName, evaluatePuzzle, formatAngles, formatState, gateRotation, type FidelityPoint, type PuzzleResult, type Puzzle, type QubitState } from "./quantum";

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
          <i className="dot" /><Tex>{startLabel}</Tex>
        </button>
      ))}
    </div>
    <p className="probeGuide" id="probeGuide">
      {probe ? <>
        <span>Target <b><Tex>{probe.targetLabel}</Tex></b></span>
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
            <div><dt>Target unitary</dt><dd><Unitary spec={unitary} /></dd></div>
            <div><dt>Gate fidelity</dt><dd>{show ? (100 * result.fidelity).toFixed(2) + "%" : "—"}</dd></div>
          </>
        )}
        {probes && sandbox && (
          <>
            <div><dt>Current</dt><dd>{step > 0 ? "3 probe outputs" : "Initial probes"}</dd></div>
            {result.cases.map((probe) => (
              <div className="probe" key={probe.label}>
                <dt><i className="dot" />{prose(probe.label)}</dt>
                <dd><Tex>{formatAngles(probe.finalBloch)}</Tex></dd>
              </div>
            ))}
          </>
        )}
        {!probes && (
          <>
            {!sandbox && <div className="anglePair"><dt>Target</dt><dd><Tex>{formatAngles(result.targetBloch)}</Tex></dd></div>}
            <div className="anglePair"><dt>Current</dt><dd><Tex>{formatAngles(result.finalBloch)}</Tex></dd></div>
            <div className="stateKet"><dt>State</dt><dd>{formatState(result.finalState).split(" + ").map((term,i)=><Tex key={i}>{(i?"+ ":"")+term}</Tex>)}</dd></div>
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
                <th scope="row"><i className="dot" /><Tex>{probe.startLabel}</Tex></th>
                <td><Tex>{probe.targetLabel}</Tex></td>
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
            <div><Tex>{`|${i}⟩`}</Tex> phase<br /><strong>{length < 1e-6 ? "—" : <Tex>{phase + "°"}</Tex>}</strong></div>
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

const FidelityCurve = memo(function FidelityCurve({ points }: { points: FidelityPoint[] }) {
  const length = points.at(-1)!.step;
  const path = points.map(({ step, fidelity }) => `${step},${1 - fidelity}`).join(" ");
  return (
    <svg viewBox={`0 0 ${length} 1`} preserveAspectRatio="none">
      <polygon points={`0,1 ${path} ${length},1`} fill="currentColor" opacity=".1" />
      <polyline points={path} stroke="currentColor" strokeWidth="1.7" vectorEffect="non-scaling-stroke" fill="none" />
    </svg>
  );
});

const percent = (f: number) => (100 * f).toFixed(2) + "%";
const shortPercent = (f: number) => Number((100 * f).toFixed(2)) + "%";

export function Review({ gates, step, running, paused, togglePause, setStep, epsilon, metric, points, peak, previous }: {
  previous?: boolean;
  gates: string[];
  step: number;
  running: boolean;
  paused: boolean;
  togglePause?: () => void;
  setStep: (step: number) => void;
  epsilon: number;
  metric?: { label: string; value: number };
  points?: FidelityPoint[];
  peak?: FidelityPoint;
}) {
  const index = Math.ceil(step);
  const turn = gates[index - 1];
  const progress = step / gates.length * 100;
  const fraction = step - index + 1;
  const action = !paused ? "Pause" : step === gates.length ? "Finish" : "Resume";
  const finishing = running && !togglePause;
  const atPeak = step === peak?.step;
  const position = step ? `Gate ${index}, ${Math.round(fraction * 100)} percent complete` : "Starting state";
  const rotation = turn && turnParts(turn, epsilon, fraction);
  const description = rotation ? (
    <span className="turnInfo">
      <b>{renderGateSymbol(turn)}</b> <span className="turnAngle"><Tex>{rotation.angle}</Tex></span> around {prose(rotation.axis)}
    </span>
  ) : <span>Starting state</span>;
  return (
    <div className={metric ? "review scoredReview" : "review"} aria-label="Shot review">
      {running ? (
        <button className="reviewLabel" onClick={togglePause} disabled={finishing}
          aria-label={action + " run"} aria-keyshortcuts="P" title={action + " run (P)"}>
          <small><Icon name={paused ? "play" : "pause"} size={14} />{action} · {index}/{gates.length}</small>
          {description}
        </button>
      ) : (
        <div className="reviewLabel">
          <small>{previous ? "Last run" : "Review"} · {index}/{gates.length}</small>
          {description}
        </div>
      )}
      {metric && <div className="reviewValue"><small>{metric.label}</small><strong>{percent(metric.value)}</strong></div>}
      <button aria-label="Previous step" disabled={!step || finishing} onClick={() => setStep(index - 1)}><Icon name="left" /></button>
      <div className={points ? "timeline plotted" : "timeline"} style={{ "--position": progress + "%", "--division": 100 / gates.length + "%" } as React.CSSProperties}>
        {points && metric && <div className="fidelityCurve" aria-hidden="true">
          <FidelityCurve points={points} />
          {peak && <i className="peakMark" style={{ left: peak.step / gates.length * 100 + "%", top: (1 - peak.fidelity) * 100 + "%" }} />}
          <i className="curveCursor" style={{ top: (1 - metric.value) * 100 + "%" }} />
        </div>}
        <input type="range" min="0" max={gates.length} step={points ? "any" : ".01"} disabled={running && !paused}
          value={step} aria-label="Scrub last run"
          aria-valuetext={metric ? `${position}, ${metric.label} ${percent(metric.value)}` : position}
          onKeyDown={event => {
            // Keep hundredth-gate keyboard steps while allowing an exact peak between ticks.
            if (!points || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
            event.preventDefault();
            const delta = event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : 1;
            setStep(Math.max(0, Math.min(gates.length, Math.round(step * 100 + delta) / 100)));
          }}
          onChange={e => setStep(e.currentTarget.valueAsNumber)} />
      </div>
      <button aria-label="Next step" disabled={step === gates.length || finishing} onClick={() => setStep(Math.floor(step) + 1)}><Icon name="right" /></button>
      {/* Keep the scrubber at the same scale when the peak becomes available. */}
      {peak && <div className="peakSlot">
        {points && <button className="jumpFidelity"
          aria-label={atPeak ? "Return to finish" : "Show peak fidelity"}
          onClick={event => {
            setStep(atPeak ? gates.length : peak.step);
            event.currentTarget.closest(".sceneStage")?.scrollIntoView({ block: "nearest" });
          }}>
          <small>{atPeak ? "Finish" : "Peak"}</small>
          {percent(atPeak ? points.at(-1)!.fidelity : peak.fidelity)}
        </button>}
      </div>}
    </div>
  );
}

// The coach explains the player's shot, without revealing the reference circuit.
export function lessonFor(puzzle: Puzzle, result: PuzzleResult, gates: string[], solved: boolean, peak?: FidelityPoint, epsilon = 0) {
  const { finalBloch: [x, y, z], targetBloch, cases } = result;
  if (peak && !solved && peak.fidelity >= (puzzle.successThreshold ?? .999)) {
    const index = Math.floor(peak.step);
    const best = shortPercent(peak.fidelity);
    const end = shortPercent(result.fidelity);
    const rule = puzzle.robust && gates.length < puzzle.gateLimit ? ` Use all ${puzzle.gateLimit} pulses.` : "";
    if (!Number.isInteger(peak.step)) {
      const at = describeTurn(gates[index], epsilon, peak.step - index);
      const angle = Number((gateRotation(gates[index]).angle * (1 + epsilon) * 180 / Math.PI).toFixed(2));
      const finish = index === gates.length - 1 ? `The full ${angle}° turn ended at ${end}.` : `The circuit finished at ${end}.`;
      return `Gate ${index + 1} reached ${best} fidelity at ${at}. ${finish}${rule}`;
    }
    const when = index ? `after gate ${index}` : "at the start";
    return `Fidelity was ${best} ${when}. The circuit finished at ${end}.${rule}`;
  }
  if (puzzle.robust) {
    if (gates.length < puzzle.gateLimit) return "Use all " + puzzle.gateLimit + " pulses. Each turn overshoots by 10%.";
    if (!solved) return "Try changing the pulse axes. A turn about −x reverses the direction of an x pulse.";
    const ideal = evaluatePuzzle(puzzle, gates, 0).fidelity;
    return ideal < (puzzle.successThreshold ?? .999)
      ? `With ideal pulses, fidelity drops to ${(ideal * 100).toFixed(2)}%. Try ε = −0.1.`
      : "Your circuit also meets the target with ideal pulses. Try ε = −0.1.";
  }
  if (puzzle.kind === "gate-design") {
    if (solved) return "All three probes finished on target up to global phase.";
    const weakest = cases.reduce((a, b) => a.fidelity < b.fidelity ? a : b);
    const aligned = cases.find(probe => probe.fidelity > 1 - 1e-10);
    if (aligned) return `At the finish, ${aligned.startLabel} matches its target. Inspect ${weakest.startLabel} to see why the whole rotation misses.`;
    return `The ${weakest.startLabel} probe finished furthest off. One matching state can hide a phase error.`;
  }
  if (solved) {
    if (puzzle.id === "plus_x") return "H put the qubit on the equator. Measuring in the Z basis now gives 0 or 1 with equal probability.";
    if (puzzle.id === "one") return "The south pole is |1⟩. A Z-basis measurement now gives 1 with certainty.";
    if (Math.abs(z) < 1e-6) return "All equator states give a 50/50 Z measurement. Their relative phases distinguish them.";
    return "The state matches the target up to a global phase, which leaves the Bloch vector unchanged.";
  }
  if (puzzle.id === "plus_x" && gates[0] === "X") return "X turns around the target axis. The x component stays at zero, so fidelity stays at 50%.";
  if (Math.abs(z - 1) < 1e-6) return "The shot ended at the north pole. A rotation around z leaves the Bloch vector unchanged.";
  if (Math.abs(z + 1) < 1e-6) return "The shot ended at |1⟩. The equator is halfway between the poles.";
  if (Math.abs(z - targetBloch[2]) < 1e-6) {
    const angle = Math.atan2(x * targetBloch[1] - y * targetBloch[0], x * targetBloch[0] + y * targetBloch[1]);
    return `The final tilt is right. The target is ${Math.round(angle * 180 / Math.PI)}° around z from the finish. Phase gates change this angle.`;
  }
  return "The final tilt is off. A z rotation preserves height, so look for a turn around a different axis.";
}
