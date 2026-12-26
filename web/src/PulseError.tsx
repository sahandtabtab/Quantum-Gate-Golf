import { Tex, prose } from "./Tex";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { describeTurn, renderGateSymbol } from "./notation";
import { blochVector, directionLabel, evaluatePuzzle, sequenceStates, type Puzzle } from "./quantum";
import Scene from "./Scene";

type Shot = {
  puzzle: Puzzle;
  gates: string[];
  pinned?: string[];
  epsilon: number;
  focusedProbe?: number;
};

// Sample both circuits against the ideal mission target, including ε = 0
// and the scored error exactly. Count settings, never interpolate a pass.
const errors = Array.from({ length: 81 }, (_, i) => (i - 40) / 200);
const indexOfError = (error: number) => Math.round(error * 200) + 40;
const percent = (fidelity: number) => (100 * fidelity).toFixed(3) + "%";
const signed = (error: number) => (error > 0 ? "+" : "") + error.toFixed(3);
const x = (i: number) => 320 * i / (errors.length - 1);

function sweep(puzzle: Puzzle, gates: string[], pinned?: string[]) {
  const threshold = puzzle.successThreshold ?? .999;
  const sample = (sequence: string[], label: string) => {
    const results = errors.map(e => evaluatePuzzle(puzzle, sequence, e));
    const hits = results.filter(result => result.fidelity >= threshold).length;
    return { label, results, hits };
  };
  const rows = [sample(gates, "Last run")];
  if (pinned) rows.push(sample(pinned, "Pinned"));

  // Keep both curves on one scale, with at least one percentage point of height.
  const minimum = Math.min(...rows.flatMap(row => row.results.map(r => r.fidelity)));
  const floor = Math.min(.99, Math.floor(minimum * 100) / 100);
  const y = (value: number) => 96 * (1 - value) / (1 - floor);
  const curves = rows.map(row => ({
    ...row, points: row.results.map((r, i) => x(i) + "," + y(r.fidelity)).join(" "),
  }));
  return { curves, threshold, floor, y };
}

export function PulseError(shot: Shot) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="explorePulse" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Icon name="pulse" size={17} />Explore pulse error<Icon name="right" size={16} />
    </button>
    {open && <Inspector {...shot} close={() => setOpen(false)} />}
  </>;
}

function Inspector({ puzzle, gates, pinned, epsilon, focusedProbe, close }: Shot & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const shot = indexOfError(epsilon);
  const [selection, select] = useState(shot);
  const [hover, preview] = useState<number>();
  const index = hover ?? selection;
  const error = errors[index];
  const design = puzzle.kind === "gate-design";
  const { curves, threshold, floor, y } = useMemo(() => sweep(puzzle, gates, pinned), [puzzle, gates, pinned]);

  // Selecting one input changes only the paths. Robust X is always judged
  // by trace overlap, even when the selected state is a perfect match.
  const { cases } = curves[0].results[index];
  const [probe, setProbe] = useState(() => focusedProbe ?? Math.max(0, cases.findIndex(c => c.startLabel === "|0⟩")));
  const { startState, targetState, targetBloch, fidelity } = cases[probe];
  const trail = sequenceStates(gates, startState, error).map(blochVector);
  const ghost = pinned && [sequenceStates(pinned, startState, error).map(blochVector)];

  const values = curves.map(c => c.label + " " + percent(c.results[index].fidelity));
  function commitPreview() {
    select(index);
    preview(undefined);
  }
  return (
    <dialog ref={dialog} className="sheet sensitivity" aria-labelledby="pulseTitle" onClose={close}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="sheetContent">
        <div className="row spread">
          <h2 id="pulseTitle">Pulse error</h2>
          <button className="tool" aria-label="Close pulse error" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        <div className="pulseGrid">
          <div className="pulseView">
            <div className="pulseSphere">
              <Scene keyVectors={trail} gateSequence={gates} gateErrorEpsilon={error} reviewStep={gates.length}
                replayNonce={index * cases.length + probe} ghostSequence={pinned} ghostVectors={ghost}
                targetVector={targetBloch} resetView={0} speed={1} solved={false}
                onGate={() => {}} onAnimationNearEnd={() => {}} onAnimationComplete={() => {}} />
            </div>
            {design && (
              <div className="switches" role="group" aria-label="Pulse error probe">
                {cases.map((c, i) => <button key={c.label} aria-pressed={probe === i}
                  onClick={() => setProbe(i)}><Tex>{c.startLabel}</Tex></button>)}
              </div>
            )}
            <div className="probeGuide">
              <span>Target <b>{directionLabel(targetState)}</b></span>
              {design && <span>{percent(fidelity)} probe match</span>}
            </div>
          </div>
          <div className="pulseData">
            <div className="row spread">
              <strong><Tex>{"ε = "+signed(error)}</Tex></strong>
              <div className="switches" role="group" aria-label="Pulse error presets">
                <button aria-pressed={error === 0} onClick={() => select(indexOfError(0))}>Ideal</button>
                <button aria-pressed={index === shot} onClick={() => select(shot)}>Scored</button>
              </div>
            </div>
            <div className="firstPulse">First pulse {renderGateSymbol(gates[0])} → {prose(describeTurn(gates[0], error))}</div>
            <div className="pulsePlot">
              <div className="pulseScale" aria-hidden="true"><span>100%</span><span>{Math.round(floor * 100)}%</span></div>
              <div className="pulseChart" onPointerLeave={() => preview(undefined)}
                onPointerMove={event => {
                  if (event.pointerType !== "mouse" || event.buttons) return;
                  const { left, width } = event.currentTarget.getBoundingClientRect();
                  const fraction = Math.max(0, Math.min(1, (event.clientX - left) / width));
                  preview(Math.round(fraction * (errors.length - 1)));
                }}>
                <svg viewBox="0 0 320 96" fill="none" aria-hidden="true">
                  <path d="M0 0H320M0 96H320M160 0V96" stroke="var(--line)" />
                  <path d={`M0 ${y(threshold)}H320`} stroke="var(--probe-2)" strokeDasharray="3 4" />
                  <path d={`M${x(index)} 0V96`} stroke="var(--muted)" />
                  {curves.map(({ label, results, points }) => (
                    <g key={label}>
                      <polyline points={points} strokeWidth="2.5" />
                      <circle cx={x(index)} cy={y(results[index].fidelity)} r="5" strokeWidth="2" fill="var(--panel)" />
                    </g>
                  ))}
                </svg>
                <input type="range" aria-label="Inspect last run at different pulse errors" min={-.2} max={.2} step={.005}
                  value={error} aria-valuenow={error} aria-valuetext={`Error ${signed(error)}, ${values.join(", ")}`}
                  onPointerDown={commitPreview} onKeyDown={commitPreview}
                  onChange={e => select(indexOfError(e.currentTarget.valueAsNumber))} />
              </div>
              <div className="row spread" aria-hidden="true"><span>−0.2</span><span>0</span><span>+0.2</span></div>
            </div>
            <table aria-label="Fidelity against the target">
              <thead><tr>
                <th>{design ? "Gate" : "State"} fidelity</th><th>At <Tex>ε</Tex></th><th>≥ {(threshold * 100).toFixed(1)}%</th>
              </tr></thead>
              <tbody>
                {curves.map(({ label, results, hits }) => (
                  <tr key={label}><th scope="row">{label}</th><td>{percent(results[index].fidelity)}</td><td>{hits} / {errors.length}</td></tr>
                ))}
              </tbody>
            </table>
            <p>Drag across {errors.length} settings. Only <Tex>{"ε = +"+epsilon}</Tex> scores.
              {!pinned && <><br />Pin one shot, then run another to compare.</>}
            </p>
          </div>
        </div>
      </div>
    </dialog>
  );
}
