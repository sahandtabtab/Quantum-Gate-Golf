import { Tex, prose } from "./Tex";
import { useMemo, useRef, useState } from "react";
import { bellExperiment, sampleBell, DEFAULT_BELL_ANGLES, type BellAngles, type BellSample } from "./bell";
import { Icon } from "./Icon";
import { PAIR_PUZZLES, PAIR_SANDBOX, simulatePair, type PairState } from "./pairs";
import type { Vec3 } from "./quantum";
import { PairScene } from "./Scene";
import "./bell.css";

const START: BellAngles = [0, 90, 0, -90];
const AXES = ["A₀", "A₁", "B₀", "B₁"];
const LIMIT = 2 * Math.SQRT2;
const PHI = PAIR_PUZZLES.find((p) => p.id === "pair-bell")!.target!;

function direction(degrees: number): Vec3 {
  const theta = degrees * Math.PI / 180;
  return [Math.sin(theta), 0, Math.cos(theta)];
}
function signed(n: number) {
  const value = Number(n.toFixed(3));
  return (value >= 0 ? "+" : "−") + Math.abs(value).toFixed(3);
}

type Props = { current: PairState; back: () => void; click: () => void };

export default function BellBench({ current, back, click }: Props) {
  const [angles, setAngles] = useState(START);
  const [selection, select] = useState(0);
  const [source, setSource] = useState(0);
  const [sample, setSample] = useState<BellSample>();
  const [lesson, explain] = useState(false);
  const [reset, resetView] = useState(0);
  const stage = useRef<HTMLDivElement>(null);

  const state = [current, PHI, PAIR_SANDBOX.initial][source];
  const run = useMemo(() => simulatePair({ ...PAIR_SANDBOX, initial: state }, []), [state]);
  const exact = bellExperiment(state, angles);
  const independent = run.final.concurrence < 1e-8;
  const a = selection >> 1, b = (selection & 1) + 2;
  const axes: [Vec3, Vec3] = [direction(angles[a]), direction(angles[b])];
  const score = exact.score.toFixed(3);

  function change(next: BellAngles, nextSource = source) {
    setAngles(next);
    setSource(nextSource);
    setSample(undefined);
  }
  function showResult() {
    const element = stage.current;
    if (element && element.getBoundingClientRect().top < 0) element.scrollIntoView({ block: "start" });
  }
  function inspect(i: number) {
    select(i < 2 ? i * 2 + (selection & 1) : a * 2 + i - 2);
  }

  return (
    <section className="labBench bellBench">
      <div className="labStage" ref={stage}>
        <div className="labViewport">
          <PairScene run={run} progress={0} resetView={reset} target={null} bases={["Z", "Z"]} measurementAxes={axes} />
          <button className="labOrbit" title="Reset view" aria-label="Reset view" onClick={() => resetView(reset + 1)}>
            <Icon name="orbit" size={23} />
          </button>
          <div className="pairConcurrence"><span className="labLabel">Detectors</span><b><Tex>{AXES[a]}</Tex> · <Tex>{AXES[b]}</Tex></b></div>
        </div>
        <div className="bellMeter">
          <div className="labPanelRow">
            <div>Exact <Tex>|S|</Tex> <strong>{exact.violates && score === "2.000" ? ">2.000" : score}</strong></div>
            <span aria-live="polite">{sample ? <>Sample <Tex>|S|</Tex> {sample.score.toFixed(3)}</> : <Tex>S = E₀₀ + E₀₁ + E₁₀ − E₁₁</Tex>}</span>
          </div>
          <div className="bellScale">
            <i style={{ width: Math.min(100, exact.score / LIMIT * 100) + "%" }} />
            <span>0</span><span>2 · Local limit</span><span><Tex>2√2</Tex></span>
          </div>
        </div>
        <div className="bellReadings" role="group" aria-label="Detector correlations">
          {exact.correlations.map((v, i) => (
            <button key={i} aria-pressed={selection === i} onClick={() => select(i)}
              aria-label={`Inspect A${i >> 1} and B${i & 1}`}>
              <span><Tex>{AXES[i >> 1]}</Tex> <Tex>{AXES[2 + (i & 1)]}</Tex></span>
              <b>{signed(v)}</b>
              <i><span style={{ left: Math.min(50, 50 + 50 * v) + "%", width: Math.abs(v) * 50 + "%" }} /></i>
              {sample && <small>{signed(sample.correlations[i])}</small>}
            </button>
          ))}
        </div>
      </div>

      <div className="labConsole">
        <section className="labBrief">
          <div className="labPanelRow">
            <button autoFocus className="bellBack" onClick={back}><Icon name="back" size={16} /> Back to circuit</button>
            <span className="labLabel">CHSH</span>
          </div>
          <h1>Bell test</h1>
          <p>Tune four detector angles to push <Tex>|S|</Tex> above 2, the limit for local hidden variables.</p>
          <div className="bellSource" role="group" aria-label="Test state">
            {["Your state", "Bell pair Φ⁺", "|00⟩"].map((label, i) => (
              <button key={i} aria-pressed={source === i} onClick={() => { click(); change(angles, i); }}>{prose(label)}</button>
            ))}
          </div>
        </section>

        <section className="bellAngles">
          <div className="labPanelRow">
            <span className="labLabel">From +z toward +x</span>
            <button onClick={() => change(START)} aria-label="Reset angles" title="Reset angles"><Icon name="reset" size={17} /></button>
          </div>
          {angles.map((angle, i) => (
            <label key={i} className={i === a || i === b ? "activeAxis" : ""}>
              <span><Tex>{AXES[i]}</Tex></span>
              <svg viewBox="-20 -20 40 40" fill="none" aria-hidden="true">
                <circle stroke="var(--line)" r="17" />
                <path d="M-17 0H17 M0-17V17" stroke="var(--line)" />
                <g transform={`rotate(${angle})`}>
                  <path d="M0 0V-17" stroke="currentColor" strokeWidth="1.7" />
                  <circle cy="-17" r="2.4" fill="currentColor" />
                </g>
              </svg>
              <input type="range" min={-180} max={180} value={angle} aria-valuetext={angle + " degrees"}
                aria-label={"Angle " + (i < 2 ? "A" : "B") + (i % 2)}
                onFocus={() => inspect(i)} onPointerDown={() => inspect(i)}
                onChange={(e) => {
                  const copy: BellAngles = [...angles];
                  copy[i] = e.currentTarget.valueAsNumber;
                  inspect(i);
                  change(copy);
                }} />
              <span><Tex>{angle+"°"}</Tex></span>
            </label>
          ))}
        </section>
        <div className="labResponse">
          <div className="labPanelRow">
            <span aria-live="polite" className={exact.violates ? "labWin" : ""}>
              {exact.violates ? (exact.score > LIMIT - 1e-10 ? "Quantum maximum" : "Above the local limit")
                : independent ? "Product state · Try Φ⁺" : "Within the local limit"}
            </span>
            <button aria-expanded={lesson} onClick={() => explain(!lesson)}>How it works <Icon name={lesson ? "close" : "guide"} size={16} /></button>
          </div>
          {sample && <p>100 copies per setting. The second row shows sampled correlations. Random variation can put a sample above a limit.</p>}
          {lesson && <>
            <p>Each detector returns +1 or −1. E is the chance of agreement minus the chance of disagreement. Tap a column to see that pair of axes.</p>
            <p><Tex>S = A₀(B₀ + B₁) + A₁(B₀ − B₁)</Tex> averaged across pairs. For preassigned local answers one bracket is zero and the other is <Tex>±2</Tex>. The absolute average cannot exceed 2.</p>
            <p>The Bell pair <Tex>(|00⟩ + |11⟩) / √2</Tex> reaches <Tex>2√2</Tex>. Some entangled states need angles outside the xz plane to violate the bound.</p>
            <button className="bellPreset" onClick={() => { change(DEFAULT_BELL_ANGLES, 1); select(0); showResult(); }}>Show maximum <Icon name="arrow" size={16} /></button>
          </>}
        </div>
        <div className="labTransport">
          <button className="labRun" onClick={() => { click(); setSample(sampleBell(state, angles, 100)); showResult(); }}>
            <Icon name="pulse" size={18} /> Sample 400 pairs
          </button>
        </div>
      </div>
    </section>
  );
}
