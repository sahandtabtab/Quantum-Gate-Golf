import { importPulse, type Pulse } from "./pulse";
import { connect } from "./stroke";
import { reordered, useGateDrag } from "./useGateDrag";
import { useCircuitDraft } from "./useCircuitDraft";
import { stepAtTime, timeAtStep, useDraftPreview } from "./useDraftPreview";
import type { LabBook, LabRecords } from "./milestones";
import { Tex, prose } from "./Tex";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import {
  EXPERIMENTS, LAB_MODES, brightPort, gateInfo, reachesThreshold, simulateExperiment, waveformGate, waveformInfo,
  type Experiment, type ExperimentFrame, type ExperimentMode, type ExperimentRun,
} from "./dynamics";
import { rememberLevel } from "./resume";
import { Icon } from "./Icon";
import { frameLabRun, ResultCue } from "./ResultCue";
import { LabScene } from "./Scene";
import type { WavePlot } from "./MiniWave";
import { InterferenceGuide } from "./InterferenceGuide";
import { StatePanel, type StateView } from "./StatePanel";
import { Tools, type Preferences } from "./Tools";
import { useSignal } from "./signal";
import "./lab.css";
import { InterferenceGoal, Interferometer, ViewGuide, viewMission, type Perspective } from "./Interference";

const LAB_KEY = "qubit-golf-lab";
type LabProps = Preferences & LabBook & {
  explore: (pulse: Pulse) => void;
  initialMode: ExperimentMode;
  initialId?: string;
  exit: () => void;
  click: () => void;
  win: () => void;
  miss: () => void;
};

export function labProgress(): LabRecords {
  try {
    const records = JSON.parse(localStorage.getItem(LAB_KEY) ?? "{}");
    const valid: LabRecords = {};
    for (const { id } of EXPERIMENTS) {
      const entry = records[id];
      if (Number.isFinite(entry?.score) && entry.score >= 0 && entry.score <= 1) {
        valid[id] = { score: entry.score, solved: entry.solved === true };
      }
    }
    return valid;
  } catch {
    return {};
  }
}

export function resetLab() {
  try { localStorage.removeItem(LAB_KEY); } catch { /* Session only. */ }
}

function percent(value: number) {
  return (value * 100).toFixed(2) + "%";
}

function scorePercent(score: number, threshold: number) {
  const label = percent(score);
  return !reachesThreshold(score, threshold) && label === percent(threshold) ? "<" + label : label;
}

function numberLabel(index: number) {
  return String(index + 1).padStart(2, "0");
}

function experiments(mode: ExperimentMode) {
  return EXPERIMENTS.filter((item) => item.mode === mode);
}

export default function Lab({ explore, initialMode, initialId, exit, options, change, records, record: save, ...sounds }: LabProps) {
  const [view, changeView] = useState<Perspective>("paths");
  const [stateView, setStateView] = useState<StateView>("Conditional spin");
  const [inDialog, setDialog] = useState(false);
  function resume(mode: ExperimentMode) {
    const levels = experiments(mode);
    return levels.find((item) => !records[item.id]?.solved) ?? levels[0];
  }
  const [experiment, setExperiment] = useState(() => EXPERIMENTS.find(item => item.id === initialId) ?? resume(initialMode));
  useEffect(() => rememberLevel("lab", experiment.id), [experiment.id]);
  const list = experiments(experiment.mode);
  const next = EXPERIMENTS[EXPERIMENTS.indexOf(experiment) + 1];

  function choose(level: Experiment) {
    sounds.click();
    setExperiment(level);
    window.scrollTo(0, 0);
  }

  function record(run: ExperimentRun) {
    const { id } = experiment;
    if (run.solved) sounds.win();
    else sounds.miss();
    if (run.constraint) return;
    const prior = records[id];
    const best = { solved: run.solved || Boolean(prior?.solved), score: Math.max(run.final.score, prior?.score ?? 0) };
    const updated = { ...records, [id]: best };
    save(updated, id);
    try { localStorage.setItem(LAB_KEY, JSON.stringify(updated)); } catch { /* Session only. */ }
  }

  return (
    <main className="lab">
      <header className="labHeader">
        <button className="labBack" onClick={exit} aria-label="Back to menu"><Icon name="back" /> Lab</button>
        <nav className="labModes" aria-label="Lab modes">
          {LAB_MODES.map(({ mode, name }) => (
            <button key={mode} aria-pressed={experiment.mode === mode} onClick={() => {
              if (experiment.mode !== mode) choose(resume(mode));
            }}>{name}</button>
          ))}
        </nav>
        <Tools compact lab guide={experiment.mode === "interference" ? { title: "Interference", content: <InterferenceGuide /> } : undefined}
          options={options} change={change} onDialog={setDialog} />
      </header>
      <ExperimentView explore={explore} key={experiment.id} stateView={stateView} setStateView={setStateView} view={view} changeView={changeView} extended={options.extended} experiment={experiment} speed={options.speed} sound={options.sound}
        click={sounds.click} inDialog={inDialog} onFinish={record} onNext={next ? () => choose(next) : exit}
        last={!next} best={records[experiment.id]?.score}
        navigation={
          <nav className="labLevels" aria-label="Experiments">
            <span className="labLabel">Experiment</span>
            {list.map((item, i) => (
              <button key={item.id} title={item.title} aria-current={item === experiment ? "step" : undefined}
                aria-label={`Experiment ${i + 1}, ${item.title}${records[item.id]?.solved ? ", solved" : ""}`}
                onClick={() => choose(item)}>
                {numberLabel(i)}{records[item.id]?.solved && <Icon name="check" size={13} />}
              </button>
            ))}
          </nav>
        }
      />
    </main>
  );
}

type ExperimentProps = {
  explore: (pulse: Pulse) => void;
  stateView: StateView;
  setStateView: (value: StateView) => void;
  view: Perspective;
  changeView: (view: Perspective) => void;
  extended: boolean;
  experiment: Experiment;
  navigation: React.ReactNode;
  speed: number;
  sound: boolean;
  click: () => void;
  inDialog: boolean;
  onFinish: (run: ExperimentRun) => void;
  onNext: () => void;
  last: boolean;
  best?: number;
};
type Draft = { gates: string[]; selected: number };
type Edit = (gates: string[], selected: number, checkpoint?: boolean) => void;

function ExperimentView({ explore, experiment, stateView, setStateView, view, changeView, navigation, extended, sound, speed, inDialog, click, onFinish, onNext, last, best }: ExperimentProps) {
  const { mode, preset, gateLimit, allowedGates } = experiment;
  const control = mode === "control";
  const interference = mode === "interference";
  const draft = useCircuitDraft(preset);
  const gates = draft.gates;
  const selected = draft.selection ?? 0;
  const [resetView, setResetView] = useState(0);
  const [scan, setScan] = useState<number>();
  const [played, setPlayed] = useState<string[]>([]);
  const [playedTime, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [showLesson, setShowLesson] = useState(false);
  const [inspectedGate, inspect] = useState("");
  const stage = useRef<HTMLDivElement>(null);
  const playhead = useRef(0);
  const recorded = useMemo(() => simulateExperiment(experiment, played), [experiment, played]);
  const preview = useDraftPreview(gates, played, stepAtTime(recorded.boundaries, playedTime));
  const shown = preview.live?.gates ?? played;
  const run = useMemo(() => shown === played ? recorded : simulateExperiment(experiment, shown),
    [experiment, shown, played, recorded]);
  const progress = preview.live ? timeAtStep(run.boundaries, preview.live.step) : playedTime;
  // Playback and export use the same time scale for every pulse.
  const duration = Math.max(2100, Math.min(8000, run.duration * 1800)) / speed;
  const plot = useMemo<WavePlot|undefined>(()=>control && played.length ? {
    fields:played.map(gate=>{ const {x,y,z}=waveformInfo(gate); return [x,y,z]; }),
    visible:[true,true,true],scales:[1,1,1],duration:run.duration,labUnits:true,
  } : undefined,[control,played,run]);
  const movie = !preview.live && played.length ? {name:mode,seconds:duration/1000,plot} : undefined;
  const frame = useMemo(() => run.at(progress), [run, progress]);
  // A painted waveform keeps its own response plot and run controls.
  const response = useMemo(() => control && experiment.noise
    ? simulateExperiment(experiment, gates).final : null, [control, experiment, gates]);
  useSignal(sound && playing && !inDialog, interference ? .75 : frame.coherence,
    interference ? 2*frame.probability-1 : frame.mean[0]);
  const dirty = played.length !== gates.length || gates.some((gate, i) => gate !== played[i]);
  const paused = !preview.live && !playing && played.length > 0 && progress < 1;
  const result = finished && !playing && !dirty && (!preview.live || (shown === gates && progress === 1));
  const locked = control && playing;
  const outcome = run.solved ? "win" : "miss";
  const full = gates.length === gateLimit;

  function seek(t: number) {
    playhead.current = t;
    setProgress(t);
    if (t === 1 && !finished) {
      setFinished(true);
      onFinish(run);
    }
  }

  useLayoutEffect(() => {
    if (!playing || inDialog) return;
    const start = performance.now() - playhead.current * duration;
    let timer = requestAnimationFrame(tick);
    function tick(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      seek(t);
      if (t < 1) timer = requestAnimationFrame(tick);
      else setPlaying(false);
    }
    return () => cancelAnimationFrame(timer);
  }, [playing, inDialog, run, duration]);

  function start(replay = false) {
    if (playing || !(replay ? played : gates).length) return;
    click();
    if (control) frameLabRun(stage.current);
    else if (interference && matchMedia("(max-width: 860px)").matches) {
      // A phase adjustment can leave the player below both figures. Keep
      // them together when they fit, without scrolling on ordinary edits.
      const diagram = stage.current?.querySelector(".labInterferometer");
      const sphere = stage.current?.querySelector(".labViewport");
      if (diagram && sphere && diagram.getBoundingClientRect().top < 0 &&
          sphere.getBoundingClientRect().bottom - diagram.getBoundingClientRect().top <= window.innerHeight) {
        diagram.scrollIntoView({block:"start"});
      } else {
        sphere?.scrollIntoView({block:"nearest"});
      }
    }
    preview.stop();
    if (!replay) {
      setPlayed(gates);
      setFinished(false);
    }
    seek(0);
    setPlaying(true);
  }

  function beginEdit() {
    inspect("");
    if (!control) {
      setPlaying(false);
      preview.preview();
    }
  }

  function edit(next: string[], index: number, checkpoint?: boolean) {
    if (locked || next.length > gateLimit) return;
    beginEdit();
    draft.edit(() => next, Math.max(0, Math.min(index, next.length - 1)),
      checkpoint === undefined ? undefined : checkpoint ? "start" : "continue");
  }

  function add(gate: string) {
    if (locked) return;
    click();
    if (full) edit(gates.map((prev, i) => i === selected ? gate : prev), selected);
    else edit([...gates, gate], gates.length);
  }

  function historyStep(redo = false) {
    if (locked || !(redo ? draft.canRedo : draft.canUndo)) return;
    click();
    beginEdit();
    if (redo) draft.redo();
    else draft.undo();
  }

  function clear() {
    click();
    edit(control ? Array(gateLimit).fill(waveformGate(0, 0, 0)) : [], 0);
    preview.stop();
    setPlayed([]);
    setFinished(false);
    seek(0);
  }

  function move(from: number, to: number) {
    click();
    edit(reordered(gates, from, to), to);
  }
  const sort = useGateDrag(gates, control, gateLimit, (next, index) => {
    click();
    edit(next, index);
  });
  const selectedGate = sort.preview?.gate || inspectedGate || gates[selected];

  function remove() {
    const next = [...gates];
    if (control) next[selected] = waveformGate(0, 0, 0);
    else next.splice(selected, 1);
    click();
    edit(next, selected);
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (inDialog || event.repeat || event.altKey) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (key === "z" || key === "y") {
          event.preventDefault();
          historyStep(key === "y" || event.shiftKey);
        }
        return;
      }
      if (event.key.toLowerCase() === "r") start();
      if (event.key === "Backspace") {
        event.preventDefault();
        historyStep();
      }
      const gate = allowedGates[Number(event.key) - 1];
      if (gate) add(gate);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [draft, playing, inDialog, allowedGates]);

  const transport = (
    <div className="labTransport">
      {playing ? (
        <button className="labRun" onClick={() => setPlaying(false)}><i className="labPause" />Pause</button>
      ) : (
        <button className="labRun" disabled={!gates.length} onClick={() => {
          if (paused && !dirty) setPlaying(true);
          else start();
        }}><Icon name="play" size={15} />{paused && !dirty ? "Resume" : "Run"}</button>
      )}
      <button className="labReplay" disabled={playing || !played.length} onClick={() => start(true)}
        title="Replay the last run"><Icon name="replay" size={17} />Replay</button>
      {result && run.solved && <button className="labNext" onClick={onNext}>{last ? "Menu" : "Next"}<Icon name="arrow" size={17} /></button>}
    </div>
  );

  const controls = <>
    <Instrument experiment={experiment} frame={frame} />
    <button className="labOrbit" aria-label="Reset view" title="Reset view" onClick={() => setResetView((v) => v + 1)}>
      <Icon name="orbit" size={23} />
    </button>
  </>;
  const cue = finished && <ResultCue outcome={outcome} hidden={!result || progress < 1} />;

  return (
    <section className="labBench">
      <div className={interference ? "labStage labInterference" : "labStage"} ref={stage}>
        {interference ? <>
          <Interferometer frame={frame} scan={scan} onScan={setScan} view={view} changeView={changeView} />
          <StatePanel movie={movie} run={run} progress={progress} frame={frame} target={experiment.target} resetView={resetView}
            view={stateView} changeView={setStateView} controls={controls}>{cue}</StatePanel>
        </> : <>
          <div className="labViewport">
            <LabScene movie={movie} scan={scan} run={run} progress={progress} mode={mode} target={experiment.target} resetView={resetView} />
            {cue}
            {controls}
          </div>
        </>}
        <Scope experiment={experiment} run={run} frame={frame} played={shown} progress={progress}
          scrub={(value) => {
            if (preview.live) return preview.seek(stepAtTime(run.boundaries, value));
            setPlaying(false);
            seek(value);
          }} />
      </div>
      <div className={response ? "labConsole labRobust" : "labConsole"}>
        <div className="labBrief">
          {interference && <InterferenceGoal />}
          {navigation}
          <h1>{experiment.title}</h1>
          <p>{prose(interference ? viewMission(experiment, view) : experiment.mission)}</p>
          {interference && <ViewGuide view={view} />}
          <div className="labGoal">
            <span>{experiment.metric} ≥ {percent(experiment.threshold)}</span>
            {best !== undefined && <span>Best {scorePercent(best, experiment.threshold)}</span>}
          </div>
        </div>
        <section className="labEdit" aria-label="Sequence editor">
          <div className="labPanelRow">
            <span className="labLabel">{control ? "Waveform" : "Sequence"}&ensp;{gates.length} / {gateLimit}</span>
            <div className="labEditTools">
              <button title="Load the starting example" disabled={locked} onClick={() => { click(); edit(preset, 0); }}>Preset</button>
              <button title="Undo" aria-label="Undo" disabled={locked || !draft.canUndo} onClick={() => historyStep()}><Icon name="undo" size={17} /></button>
              {draft.canRedo && <button title="Redo" aria-label="Redo" disabled={locked} onClick={() => historyStep(true)}><Icon name="redo" size={17} /></button>}
              <button title="Clear sequence" aria-label="Clear sequence" disabled={locked || (!gates.length && !played.length)} onClick={clear}><Icon name="reset" size={17} /></button>
            </div>
          </div>
          {control ? (
            <>
              <Waveform gates={gates} selected={selected} disabled={playing} edit={edit} />
              <button className="labExplore" disabled={playing} onClick={()=>explore(importPulse(experiment,gates))}>
                <Icon name="flask" size={15}/>Explore in Sandbox
              </button>
            </>
          ) : (
            <div {...sort.row} className="labWire" style={{ gridTemplateColumns: `repeat(${gateLimit}, minmax(0, 1fr))` }}>
              {sort.tiles.map(({index:i, gate}) => (
                <button key={i} {...sort.gate(i)} aria-label={`Select pulse ${i + 1}, ${gateInfo(gate).description}`}
                  aria-pressed={i === (sort.preview?.from ?? selected)} onClick={() => draft.select(i)}>
                  <GateLabel gate={gate} />
                </button>
              ))}
              {Array.from({ length: gateLimit - sort.occupied }, (_, i) =>
                <span key={i}>{numberLabel(sort.occupied + i)}</span>)}
            </div>
          )}
          <div className="labPanelRow labSelection">
            {control ? <>
              <span>Slice {numberLabel(selected)} · <Tex>Δt = 0.25</Tex></span>
              <button className="labRepeat" disabled={playing} onClick={() => { click(); edit(Array(gateLimit).fill(gates[selected]), selected); }}
                title="Copy this slice to every position">Fill all</button>
            </> : <span>{sort.preview ? <strong>{sort.hint} </strong>
              : extended && full && !playing && <strong>Replace {numberLabel(selected)} · </strong>}
              {selectedGate ? prose(gateInfo(selectedGate).description) : "Drag pulses here"}</span>}
            {(control || extended) && <div className="labEditTools">
                <button aria-label="Move left" title="Move left" disabled={locked || selected <= 0} onClick={() => move(selected, selected - 1)}><Icon name="left" size={17} /></button>
                <button aria-label="Move right" title="Move right" disabled={locked || selected >= gates.length - 1} onClick={() => move(selected, selected + 1)}><Icon name="right" size={17} /></button>
              <button aria-label={control ? "Zero selected slice" : "Remove pulse"} title={control ? "Zero slice" : "Remove pulse"}
                disabled={locked || !gates.length} onClick={remove}><Icon name="close" size={17} /></button>
            </div>}
          </div>
          {!control && (
            <div {...sort.palette} className="labPalette" style={{ gridTemplateColumns: `repeat(${allowedGates.length > 5 ? Math.ceil(allowedGates.length / 2) : allowedGates.length}, 1fr)` }}>
              {allowedGates.map((name) => (
                <button key={name} {...sort.tool(name)} aria-label={`${full ? "Replace with" : "Add"} ${gateInfo(name).symbol}`} title={gateInfo(name).description}
                  onClick={() => add(name)} onMouseEnter={() => inspect(name)} onMouseLeave={() => inspect("")}
                  onFocus={() => inspect(name)} onBlur={() => inspect("")}>
                  <GateLabel gate={name} />
                </button>
              ))}
            </div>
          )}
        </section>
        {(!control || response) && <Probe experiment={experiment} frame={response ?? frame} scan={scan} onScan={setScan} />}
        <div className="labResponse">
          <div className="labPanelRow">
            <span aria-live="polite" data-outcome={result ? outcome : undefined}>
              {result && <Icon name={run.solved ? "check" : "close"} size={18} />}
              {result ? (run.solved ? "Solved" : "Try again") + " · " + scorePercent(run.final.score, experiment.threshold)
                : playing ? "Running" : preview.live ? "Live preview" : paused && !dirty ? "Paused" : played.length ? "Draft changed"
                : gates === preset ? "Run the preset or edit it" : gates.length ? "Ready to run" : "Empty sequence"}
            </span>
            <button aria-expanded={showLesson} onClick={() => setShowLesson(!showLesson)}>
              How it works <Icon name={showLesson ? "close" : "guide"} size={16} />
            </button>
          </div>
          {result && run.constraint && <p>{run.constraint}</p>}
          {showLesson && interference && <ViewGuide view={view} detail />}
          {showLesson && <p>{prose(experiment.lesson)}</p>}
          {showLesson && interference && (
            <p>Drag the reference phase to preview how the outputs change. Your score uses the phase marked below the graph.</p>
          )}
        </div>
        {transport}
      </div>
    </section>
  );
}

function GateLabel({ gate }: { gate: string }) {
  const symbol = gateInfo(gate).symbol;
  const match = /^(.+?)(₋?)(ₓ|ᵧ|ᶻ)$/.exec(symbol);
  if (!match) return <span><Tex>{symbol}</Tex></span>;
  const [, angle, minus, axis] = match;
  return <span className={symbol.length > 4 ? "labLongGate" : ""}>
    <Tex>{angle+"_{"+(minus?"-":"")+(axis==="ₓ"?"x":axis==="ᵧ"?"y":"z")+"}"}</Tex>
  </span>;
}

function Instrument({ experiment, frame }: { experiment: Experiment; frame: ExperimentFrame }) {
  const { mean, overlap, vectors, phase } = frame;
  if (experiment.mode === "interference") {
    return (
      <aside className="labInstrument labPhase" title="Phase of the spin on B relative to the unshifted reference on A">
        <span className="labLabel">Phase</span>
        <svg viewBox="-19 -19 38 38" aria-label="Spin overlap between paths A and B" role="img">
          <circle r={16} fill="none" stroke="var(--line)" />
          <path d="M-18 0H18M0-18V18" stroke="var(--line)" />
          <line x2={16 * overlap.re} y2={-16 * overlap.im} stroke="var(--cyan)" strokeWidth={1.5} />
          <circle cx={16 * overlap.re} cy={-16 * overlap.im} r={2} fill="var(--cyan)" />
        </svg>
        <span>{phase === null ? "Undefined" : <Tex>{(phase * 180 / Math.PI).toFixed(1) + "°"}</Tex>}</span>
      </aside>
    );
  }
  return (
    <aside className="labInstrument" title="Bloch vector components">
      <span className="labLabel">{vectors.length > 1 ? "Mean" : "State"}</span>
      {mean.map((v, i) => <span key={i}><Tex>{"xyz"[i]}</Tex> &nbsp;{v < -.0005 ? "−" : "+"}{Math.abs(v).toFixed(3)}</span>)}
    </aside>
  );
}

// Scan one parameter at the current time without changing the challenge or its score.
function Probe({ experiment, frame, scan, onScan }: {
  experiment: Experiment;
  frame: ExperimentFrame;
  scan?: number;
  onScan: (index: number | undefined) => void;
}) {
  const { vectors, overlap, mean } = frame;
  const { mode, noise, target } = experiment;
  const cloud = vectors.length > 1;
  const phase = mode === "interference";
  const limit = cloud ? vectors.length - 1 : 360;
  const draft = mode === "control";
  const parameter = cloud
    ? noise === "amplitude" ? "Amplitude error" : noise === "rabi" ? "Rabi error" : draft ? "Resonance offset" : "Initial detuning"
    : phase ? "Reference phase" : "Axis from +z to +x";
  const quantity = cloud ? "Fidelity" : phase ? "Bright" : "P(+)";
  const samples = useMemo(() => {
    if (cloud) {
      const [x, y, z] = target;
      return vectors.map(([u, v, w]) => (1 + x * u + y * v + z * w) / 2);
    }
    return Array.from({ length: 361 }, (_, i) => {
      if (phase) return brightPort(overlap, i - 180);
      // Open systems project along a freely chosen axis on the Bloch sphere.
      const angle = Math.PI * (i - 180) / 180;
      return (1 + mean[2] * Math.cos(angle) + mean[0] * Math.sin(angle)) / 2;
    });
  }, [vectors, mean, overlap, phase, cloud, target]);
  const minimum = draft ? Math.min(...samples) : 0;
  const index = scan ?? (draft ? samples.indexOf(minimum) : limit / 2);
  const offset = index * 2 / limit - 1;
  const unit = mode === "echo" ? offset.toFixed(3) + "π/τ" : (20 * offset).toFixed(1) + "%";
  const value = cloud ? unit : (index - 180) + "°";
  // Magnify the final few percent for robust waveforms, keeping the
  // dashed pass mark and every member of the ensemble on the plot.
  const floor = draft ? [99, 95, 90, 75, 50].find(n => n / 100 <= Math.min(minimum, experiment.threshold - .002)) ?? 0 : 0;
  const y = (v: number) => 100 * (1 - v) / (1 - floor / 100);
  const points = samples.map((v, i) => `${i},${y(v).toFixed(2)}`).join(" ");

  return (
    <section className="labProbe" aria-label={parameter + " scan"}>
      <div className="labPanelRow">
        <span>{parameter} <b><Tex>{value}</Tex></b> {scan !== undefined && <button aria-label="Reset scan" onClick={() => onScan(undefined)}><Icon name="close" size={13} /></button>}</span>
        <span>{draft ? "Draft fidelity" : quantity==="P(+)"?<Tex>{quantity}</Tex>:quantity} <b>{percent(samples[index])}</b></span>
      </div>
      <div className="labScan">
        <svg viewBox={`0 0 ${limit} 100`} preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 0 H${limit} M0 50 H${limit} M0 100 H${limit} M${limit / 2} 0 v100`}
            stroke="var(--line)" vectorEffect="non-scaling-stroke" />
          {draft && <path d={`M0 ${y(experiment.threshold)} H${limit}`} stroke="var(--labGold)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
          <polyline points={points} stroke="var(--cyan)" fill="none" vectorEffect="non-scaling-stroke" strokeWidth={1.5} />
        </svg>
        <i style={{ left: 100 * index / limit + "%" }}><i style={{ top: y(samples[index]) + "%" }} /></i>
        <input type="range" aria-label={parameter} aria-valuetext={`${value}, ${quantity} ${percent(samples[index])}`}
          min={0} max={limit} value={index} onChange={(event) => onScan(event.currentTarget.valueAsNumber)} onDoubleClick={() => onScan(undefined)} />
      </div>
      <div className="labPanelRow labEndpoints" aria-hidden="true">
        <span><Tex>{cloud ? mode === "echo" ? "−π/τ" : "−20%" : "−180°"}</Tex></span>
        <span>{draft ? <>{floor}% to 100% · dashed goal</> : cloud ? `${vectors.length} spins` : phase ? <>Scored at <Tex>{experiment.metric === "Phase match" ? "+90°" : "0°"}</Tex></> : "Measurement preview"}</span>
        <span><Tex>{cloud ? mode === "echo" ? "+π/τ" : "+20%" : "+180°"}</Tex></span>
      </div>
    </section>
  );
}

const traces = {
  coherence: { label: "Coherence", read: (f: ExperimentFrame) => f.coherence },
  purity: { label: "Purity", read: (f: ExperimentFrame) => f.purity },
  population: { label: "P(0)", read: (f: ExperimentFrame) => f.probability },
  visibility: { label: "Visibility", read: (f: ExperimentFrame) => Math.hypot(f.overlap.re, f.overlap.im) },
  bright: { label: "Bright port", read: (f: ExperimentFrame) => f.probability },
  dark: { label: "Dark port", read: (f: ExperimentFrame) => 1 - f.probability },
};
type Trace = keyof typeof traces;

type ScopeProps = {
  experiment: Experiment;
  run: ExperimentRun;
  progress: number;
  frame: ExperimentFrame;
  played: string[];
  scrub: (time: number) => void;
};

function Scope({ experiment, run, progress, frame, played, scrub }: ScopeProps) {
  const interference = experiment.mode === "interference";
  const [trace, setTrace] = useState<Trace>(interference ? "visibility" : experiment.mode === "open" ? "purity" : "coherence");
  const { label, read } = traces[trace];
  const curves = useMemo(() => {
    const samples = Array.from({ length: 151 }, (_, i) => run.at(i / 150));
    function path(values: number[]) {
      return values.map((v, i) => `${i ? "L" : "M"}${i} ${(100 * (1 - v)).toFixed(3)}`).join("");
    }
    return { score: path(samples.map((s) => s.score)), comparison: path(samples.map(read)) };
  }, [run, read]);
  const active = played.length > 0;
  const previous = run.boundaries.filter((t) => t < progress - .0001).at(-1);
  const next = run.boundaries.find((t) => t > progress + .0001);

  return (
    <div className="labScope">
      <div className="labScopeHead">
        <div className="labTraceLabel">{experiment.metric}<b>{scorePercent(frame.score, experiment.threshold)}</b></div>
        <div className="labTraceLabel labComparison">
          <label>
            {label==="P(0)"?<Tex>{label}</Tex>:label}<Icon name="right" size={12} />
            <select value={trace} aria-label="Comparison trace" onChange={(e) => setTrace(e.target.value as Trace)}>
              {(interference ? ["visibility", "bright", "dark"] as const : ["coherence", "purity", "population"] as const)
                .filter((key) => traces[key].label !== experiment.metric)
                .map((key) => <option key={key} value={key}>{traces[key].label}</option>)}
            </select>
          </label>
          <b>{percent(read(frame))}</b>
        </div>
        <div className="labStep">
          <button aria-label="Previous step" disabled={!active || previous === undefined} onClick={() => scrub(previous ?? 0)}>
            <Icon name="left" size={16} />
          </button>
          <span>t &nbsp;{frame.time.toFixed(2)}</span>
          <button aria-label="Next step" disabled={!active || next === undefined} onClick={() => scrub(next ?? 1)}>
            <Icon name="right" size={16} />
          </button>
        </div>
      </div>
      <div className="labPlot">
        <svg viewBox="0 0 150 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 0H150M0 50H150M0 100H150" stroke="var(--line)" vectorEffect="non-scaling-stroke" />
          {run.boundaries.map((t, i) => (
            <line key={i} x1={150 * t} x2={150 * t} y2="100" stroke="var(--line)" vectorEffect="non-scaling-stroke" />
          ))}
          <g fill="none" strokeWidth="1.6">
            <path d={curves.comparison} stroke="var(--labGold)" vectorEffect="non-scaling-stroke" />
            <path d={curves.score} stroke="var(--cyan)" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        {active && <>
          <div className="labAhead" style={{ left: progress * 100 + "%" }} />
          <i className="labCursor" style={{ left: progress * 100 + "%" }}>
            <i style={{ top: 100 * (1 - read(frame)) + "%" }} />
            <i style={{ top: 100 * (1 - frame.score) + "%" }} />
          </i>
        </>}
        <div className="labPlotLabels">
          {active ? played.map((gate, i) => (
            <span key={i} className={i === frame.gateIndex ? "labActivePulse" : ""}
              style={{ width: 100 * (run.boundaries[i + 1] - run.boundaries[i]) + "%" }}>
              {experiment.mode === "control" ? numberLabel(i) : <GateLabel gate={gate} />}
            </span>
          )) : <span>Run to record a trace</span>}
        </div>
        <input type="range" min="0" max="1" step=".0001" value={progress} disabled={!active}
          aria-label="Scrub the last run" aria-valuetext={`Time ${frame.time.toFixed(2)} of ${run.duration.toFixed(2)}`}
          onChange={(event) => scrub(event.currentTarget.valueAsNumber)} />
      </div>
    </div>
  );
}

const AXES = ["x", "y", "z"] as const;
type Axis = (typeof AXES)[number];
type WaveformProps = Draft & { edit: Edit; disabled: boolean };

function setField(gate: string, axis: Axis, value: number) {
  const field = waveformInfo(gate);
  field[axis] = Math.min(1, Math.max(-1, value));
  return waveformGate(field.x, field.y, field.z, field.duration);
}

function Waveform({ gates, selected, edit, disabled }: WaveformProps) {
  const drag = useRef<{ id: number; index: number; value: number; gates: string[] } | null>(null);
  const samples = gates.map(waveformInfo);

  // Treat a freehand stroke as one edit, including columns skipped between pointer events.
  function paint(e: PointerEvent<HTMLDivElement>, axis: Axis) {
    if (disabled || !e.isPrimary) return;
    const first = e.type === "pointerdown";
    const prev = drag.current;
    if (first) e.currentTarget.setPointerCapture(e.pointerId);
    else if (!prev || prev.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const index = Math.max(0, Math.min(gates.length - 1, Math.floor(x * gates.length)));
    const value = Math.min(1, Math.max(-1, Math.round(8 * (1 - 2 * (e.clientY - rect.top) / rect.height)) / 8));
    const next = [...(first || !prev ? gates : prev.gates)];
    if (!first && prev) {
      if (index === prev.index && value === prev.value) return;
    }
    connect(first || !prev ? { index, value } : prev, { index, value }, (i, y) => {
      next[i] = setField(next[i], axis, Math.round(8 * y) / 8);
    });
    drag.current = { id: e.pointerId, index, value, gates: next };
    edit(next, index, first);
  }

  function adjust(index: number, axis: Axis, value: number) {
    const next = [...gates];
    next[index] = setField(next[index], axis, value);
    edit(next, index);
  }

  return (
    <div className="labWave">
      <p>Drag across a row to shape the drive in units of <Tex>π</Tex>.</p>
      {AXES.map((axis) => (
        <div className="labChannel" key={axis}>
          <span><Tex>{axis}</Tex></span>
          <div className="labTrack" onPointerDown={(e) => paint(e, axis)} onPointerMove={(e) => paint(e, axis)}
            onLostPointerCapture={() => { drag.current = null; }}>
            {samples.map((sample, i) => (
              <div key={i} role="slider" tabIndex={disabled ? -1 : 0} aria-disabled={disabled}
                aria-label={`${axis} drive, slice ${i + 1}`} aria-valuenow={sample[axis]} aria-valuemin={-1}
                aria-valuemax={1} aria-orientation="vertical" className={i === selected ? "labChosen" : ""}
                onKeyDown={(e) => {
                  if (disabled) return;
                  const step = e.shiftKey ? .25 : .125;
                  const values: Record<string, number> = {
                    ArrowUp: sample[axis] + step, ArrowRight: sample[axis] + step,
                    ArrowDown: sample[axis] - step, ArrowLeft: sample[axis] - step,
                    Home: -1, End: 1, Delete: 0,
                  };
                  if (Object.hasOwn(values, e.key)) {
                    e.preventDefault();
                    adjust(i, axis, values[e.key]);
                  }
                }}>
                <i style={{ bottom: 50 * (1 + Math.min(0, sample[axis])) + "%", height: 50 * Math.abs(sample[axis]) + "%" }} />
                <b style={{ bottom: 50 * (1 + sample[axis]) + "%" }} />
              </div>
            ))}
          </div>
          <span>{samples[selected][axis].toFixed(3)}</span>
        </div>
      ))}
    </div>
  );
}
