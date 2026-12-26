import { Icon } from "./Icon";
import { describeTurn, renderGateSymbol, renderMathLabel } from "./notation";
import { formatAngles, formatState, type PuzzleResult, type Puzzle } from "./quantum";

type AnalysisProps = {
  puzzle: Puzzle;
  result: PuzzleResult;
  probes: boolean;
  unitary: string | null;
  step: number;
  expansion?: React.ReactNode;
  show: boolean;
};

export function Analysis({ puzzle, result, probes, unitary, step, expansion, show }: AnalysisProps) {
  const sandbox = puzzle.kind === "sandbox";
  const probability = (1 + result.finalBloch[2]) / 2;
  const threshold = puzzle.successThreshold ?? .999;
  return (
    <section className="details">
      <div className="row spread">
        <h2><Icon name="pulse" />Readout</h2>
        <small>{!step ? "Initial" : "After gate " + step}</small>
      </div>
      <dl>
        {unitary && (
          <>
            <div><dt>Target unitary</dt><dd>{unitary}</dd></div>
            <div><dt>Gate fidelity</dt><dd>{show ? (100 * result.fidelity).toFixed(2) + "%" : "—"}</dd></div>
          </>
        )}
        {probes ? (
          <>
            {sandbox && <div><dt>Current</dt><dd>{show ? "3 probe outputs" : "Initial probes"}</dd></div>}
            {result.cases.map((probe) => (
              <div className="probe" key={probe.label}>
                <dt><i className="dot" />{probe.label}</dt>
                <dd>{sandbox ? formatAngles(probe.finalBloch) : (
                  <>{renderMathLabel(probe.startLabel + " → " + probe.targetLabel)} <b className={show && probe.fidelity >= threshold ? "pass" : ""}>{show ? (100 * probe.fidelity).toFixed(1) + "%" : "—"}</b></>
                )}</dd>
              </div>
            ))}
          </>
        ) : (
          <>
            {!sandbox && <div><dt>Target</dt><dd>{formatAngles(result.targetBloch)}</dd></div>}
            <div><dt>Current</dt><dd>{formatAngles(result.finalBloch)}</dd></div>
            <div><dt>State</dt><dd>{formatState(result.finalState)}</dd></div>
          </>
        )}
        {expansion && <div><dt>Fidelity expansion</dt><dd>{expansion}</dd></div>}
      </dl>
      {!probes && (
        <div className="probability" aria-label="Measurement probabilities in the Z basis">
          <div className="row spread">
            <span>P(|0⟩) &nbsp;{(probability * 100).toFixed(1)}%</span>
            <span>P(|1⟩) &nbsp;{((1 - probability) * 100).toFixed(1)}%</span>
          </div>
          <div className="meter"><i style={{ width: 100 * probability + "%" }} /></div>
        </div>
      )}
    </section>
  );
}

export function Review({ gates, step, running, setStep, epsilon }: {
  gates: string[];
  step: number;
  running: boolean;
  setStep: (step: number) => void;
  epsilon: number;
}) {
  const turn = gates[step - 1];
  return (
    <div className="review" aria-label="Shot review">
      <button aria-label="Previous step" disabled={!step || running} onClick={() => setStep(step - 1)}><Icon name="left" /></button>
      <div>
        <small>{running ? "Playing" : "Review"} · {step}/{gates.length}</small>
        {turn ? <span><b>{renderGateSymbol(turn)}</b> {describeTurn(turn, epsilon)}</span> : <span>Starting state</span>}
      </div>
      <button aria-label="Next step" disabled={step === gates.length || running} onClick={() => setStep(step + 1)}><Icon name="right" /></button>
    </div>
  );
}

// The coach explains the player's shot, without revealing the reference circuit.
export function lessonFor(puzzle: Puzzle, result: PuzzleResult, gates: string[], solved: boolean) {
  const { finalBloch: [x, y, z], targetBloch, cases } = result;
  if (puzzle.robust) {
    if (gates.length < puzzle.gateLimit) return "Use all " + puzzle.gateLimit + " pulses. Each turn overshoots by 10%.";
    return solved ? "The turns compensate for each other at this error setting." :
      "Try changing the pulse axes. A turn about −x reverses the direction of an x pulse.";
  }
  if (puzzle.kind === "gate-design") {
    if (solved) return "All three probes agree with the target rotation up to global phase.";
    const weakest = cases.reduce((a, b) => a.fidelity < b.fidelity ? a : b);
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
