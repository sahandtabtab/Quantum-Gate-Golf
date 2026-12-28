import { useMemo, useState, type ReactNode } from "react";
import type { ExperimentFrame, ExperimentRun } from "./dynamics";
import { jointFrame, jointTrajectory, pathTrajectory } from "./interferenceState";
import { LabScene, PairScene, type Recording } from "./Scene";
import { Tex } from "./Tex";
import { Icon } from "./Icon";
import type { Complex, Vec3 } from "./quantum";

const choices = ["Conditional spin", "Path qubit", "Both qubits"] as const;
export type StateView = typeof choices[number];
const basis = ["|A0⟩", "|A1⟩", "|B0⟩", "|B1⟩"];

function amplitude({ re, im }: Complex) {
  const real = Number(re.toFixed(2)), imag = Number(im.toFixed(2));
  if (!imag) return real.toFixed(2);
  if (!real) return imag.toFixed(2) + "i";
  return real.toFixed(2) + (imag < 0 ? "−" : "+") + Math.abs(imag).toFixed(2) + "i";
}

export function JointEquation() {
  return <Tex source="|\Psi\rangle=\frac{1}{\sqrt{2}}\big(|A\rangle|0\rangle+|B\rangle U|0\rangle\big)">
    |Ψ⟩ = (|A⟩|0⟩ + |B⟩U|0⟩)/√2
  </Tex>;
}

function JointState({ state }: { state: Complex[] }) {
  const [expanded, expand] = useState(false);
  return <div className="jointState">
    <div className="jointFormula">
      <JointEquation />
      <button aria-expanded={expanded} onClick={() => expand(!expanded)}>
        Amplitudes <Icon name="right" size={14} />
      </button>
    </div>
    {expanded && <dl className="jointValues" aria-label="Joint amplitudes before readout">
      {state.map((z, i) => <div key={basis[i]}>
        <dt><Tex>{basis[i]}</Tex></dt>
        <dd><Tex>{amplitude(z)}</Tex></dd>
      </div>)}
    </dl>}
  </div>;
}

type Props = Recording & {
  run: ExperimentRun;
  progress: number;
  frame: ExperimentFrame;
  target: Vec3;
  resetView: number;
  view: StateView;
  changeView: (view: StateView) => void;
  controls: ReactNode;
  children: ReactNode;
};

export function StatePanel({ movie, run, progress, frame, target, resetView, view, changeView, controls, children }: Props) {
  const pair = useMemo(() => jointTrajectory(run), [run]);
  const path = useMemo(() => pathTrajectory(run), [run]);
  const both = view === "Both qubits";
  const reduced = view === "Path qubit";
  const joint = both ? jointFrame(frame) : null;
  return <section className="spinPanel" aria-label="State before readout" data-pair={both}>
    <div className="stateSwitch" role="group" aria-label="Bloch sphere view">
      {choices.map(choice => <button key={choice} aria-pressed={choice === view}
        onClick={() => changeView(choice)}>{choice}</button>)}
    </div>
    {joint && <JointState state={joint.state} />}
    <div className="labViewport">
      {both
        ? <PairScene movie={movie} run={pair} progress={progress} resetView={resetView} target={null} bases={null} labels={["Path", "Spin"]} />
        : <LabScene movie={movie} run={reduced ? path : run} mode="interference" target={target} progress={progress} resetView={resetView} />}
      {children}
    </div>
    <div className="stateCaption">
      {joint ? <>
        <span>Two reduced states of one four-dimensional system. Shorter vectors mean greater entanglement.</span>
        <span>Concurrence <b>{joint.concurrence.toFixed(3)}</b></span>
      </> : reduced ? <>
        <Tex source="\rho_{\rm path}=\operatorname{Tr}_{\rm spin}(|\Psi\rangle\langle\Psi|)">ρpath = Trspin(|Ψ⟩⟨Ψ|)</Tex>
        <span>Vector length = visibility <b>{Math.hypot(frame.overlap.re, frame.overlap.im).toFixed(3)}</b></span>
      </> : <>
        <Tex source="|\psi_B\rangle=U|0\rangle">|ψ_B⟩ = U|0⟩</Tex>
        <span>Spin state conditioned on path B.</span>
      </>}
    </div>
    {controls}
  </section>;
}
