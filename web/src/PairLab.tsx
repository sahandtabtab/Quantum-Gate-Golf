import { reordered, useGateDrag } from "./useGateDrag";
import { useCircuitDraft } from "./useCircuitDraft";
import { stepAtTime, timeAtStep, useDraftPreview } from "./useDraftPreview";
import type { LabBook, LabRecords } from "./milestones";
import { Tex, prose } from "./Tex";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { rememberLevel } from "./resume";
import BellBench from "./BellBench";
import { Icon } from "./Icon";
import { ResultCue } from "./ResultCue";
import { PairScene } from "./Scene";
import { Tools, type Preferences } from "./Tools";
import { useSignal } from "./signal";
import {
  PAIR_PUZZLES, PAIR_SANDBOX, compareDetectors, measurePair, pairBasis, pairGateInfo, pairThreshold, simulatePair,
  type Basis, type PairFrame, type PairGate, type PairPuzzle, type PairRun, type PairState,
} from "./pairs";
import "./lab.css";
import "./pair.css";

const PAIR_KEY = "qubit-golf-pairs";
const QUBITS = ["A", "B"] as const;
const BASES: Basis[] = ["X", "Y", "Z"];
const LABELS = { X: ["+", "−"], Y: ["+i", "−i"], Z: ["0", "1"] };
type Wire = typeof QUBITS[number];
type PairProps = Preferences & LabBook & { initialId?: string; exit: () => void; click: () => void; win: () => void; miss: () => void };

export function pairProgress(): LabRecords {
  try {
    const parsed = JSON.parse(localStorage.getItem(PAIR_KEY) ?? "{}");
    const records: LabRecords = {};
    for (const { id } of PAIR_PUZZLES) {
      const entry = parsed[id];
      if (Number.isFinite(entry?.score) && entry.score >= 0 && entry.score <= 1) {
        records[id] = { solved: entry.solved === true, score: entry.score };
      }
    }
    return records;
  } catch {
    return {};
  }
}

export function resetPairs() {
  try { localStorage.removeItem(PAIR_KEY); } catch { /* Session only. */ }
}

const percent = (n: number) => (100 * n).toFixed(2) + "%";
const number = (i: number) => String(i + 1).padStart(2, "0");

export default function PairLab({ options, change, exit, click, win, miss, initialId, records, record }: PairProps) {
  const [puzzle, setPuzzle] = useState(() => PAIR_PUZZLES.find(p => p.id === initialId)
    ?? PAIR_PUZZLES.find(p => !records[p.id]?.solved) ?? PAIR_PUZZLES[0]);
  const [dialog, setDialog] = useState(false);
  const index = PAIR_PUZZLES.indexOf(puzzle);
  const next = PAIR_PUZZLES[index + 1];
  useEffect(() => { if (index >= 0) rememberLevel("lab", puzzle.id); }, [index, puzzle.id]);

  function choose(item: PairPuzzle) {
    click();
    setPuzzle(item);
    window.scrollTo(0, 0);
  }

  function finish(run: PairRun) {
    if (run.final.score === null) return;
    if (run.solved) win();
    else miss();
    if (run.constraint) return;
    const prior = records[puzzle.id];
    const entry = { solved: run.solved || Boolean(prior?.solved), score: Math.max(run.final.score, prior?.score ?? 0) };
    const saved = { ...records, [puzzle.id]: entry };
    record(saved, puzzle.id);
    try { localStorage.setItem(PAIR_KEY, JSON.stringify(saved)); } catch { /* Session only. */ }
  }

  return (
    <main className="lab pairLab">
      <header className="labHeader">
        <button className="labBack" aria-label="Back to menu" onClick={exit}><Icon name="back" />Two-qubit lab</button>
        <nav className="pairMissions" aria-label="Two-qubit missions">
          <div className="pairNumbers">
            {PAIR_PUZZLES.map((item, i) => (
              <button key={item.id} title={item.title} aria-current={i === index ? "step" : undefined}
                className={records[item.id]?.solved ? "pairDone" : ""}
                aria-label={`Mission ${i + 1}, ${item.title}${records[item.id]?.solved ? ", solved" : ""}`}
                onClick={() => choose(item)}>{number(i)}</button>
            ))}
          </div>
          <select aria-label="Select mission" value={index} onChange={(e) => choose(PAIR_PUZZLES[Number(e.target.value)])}>
            <option value="-1" disabled>Choose a mission</option>
            {PAIR_PUZZLES.map((item, i) => (
              <option key={item.id} value={i}>{number(i)} · {item.title}{records[item.id]?.solved ? " ✓" : ""}</option>
            ))}
          </select>
          <button className="pairFree" aria-pressed={index < 0} onClick={() => choose(PAIR_SANDBOX)}>
            <Icon name="flask" size={16} />Sandbox
          </button>
        </nav>
        <Tools compact pairs options={options} change={change} onDialog={setDialog} />
      </header>
      <Session key={puzzle.id} puzzle={puzzle} index={index} best={records[puzzle.id]?.score}
        dialog={dialog} options={options} click={click} finish={finish} advance={next ? () => choose(next) : exit} />
    </main>
  );
}

export function PairSandbox({ options, change, click, exit, children }:
  Pick<PairProps, "options" | "change" | "click" | "exit"> & { children: React.ReactNode }) {
  const [dialog, setDialog] = useState(false);
  return (
    <main className="lab pairLab pairFreePlay">
      <header className="labHeader">
        <button className="labBack" aria-label="Main menu" onClick={exit}><Icon name="back" />Sandbox</button>
        {children}
        <Tools compact pairs options={options} change={change} onDialog={setDialog} />
      </header>
      <Session puzzle={PAIR_SANDBOX} index={-1} dialog={dialog} options={options} click={click} />
    </main>
  );
}

type SessionProps = {
  puzzle: PairPuzzle;
  index: number;
  best?: number;
  dialog: boolean;
  options: Preferences["options"];
  click: () => void;
  finish?: (run: PairRun) => void;
  advance?: () => void;
};
type Draft = { gates: PairGate[]; selected: number };
type Measurement = { state: PairState; report: string };

type TimelineProps = {
  run: PairRun;
  progress: number;
  played: PairGate[];
  measuring: boolean;
  scrub: (value: number) => void;
};

function Timeline({ run, progress, played, measuring, scrub }: TimelineProps) {
  // The slider rounds to four decimals. Keep the adjacent boundary reachable
  // even when the playhead is only one slider increment from an endpoint.
  const previous = run.boundaries.filter((t) => t < progress - .00005).at(-1);
  const next = run.boundaries.find((t) => t > progress + .00005);
  const frame = run.at(progress);
  const active = played[frame.gateIndex];
  return (
    <div className="pairTime">
      <span>{measuring ? "Measured copy" : active ? gateLabel(active) : "Initial state"}</span>
      <button aria-label="Previous gate" disabled={!active || previous === undefined} onClick={() => scrub(previous ?? 0)}>
        <Icon name="left" size={17} />
      </button>
      <div className="pairTrack">
        <i style={{ width: progress * 100 + "%" }} />
        {run.boundaries.map((t, i) => <b key={i} style={{ left: t * 100 + "%" }} />)}
        <input type="range" min={0} max={1} step={.0001} disabled={!active} value={progress}
          aria-label="Scrub circuit" aria-valuetext={`Gate ${active ? frame.gateIndex + 1 : 0} of ${played.length}, ${percent(frame.gateProgress)}`}
          onChange={(e) => scrub(e.currentTarget.valueAsNumber)} />
      </div>
      <button aria-label="Next gate" disabled={!active || next === undefined} onClick={() => scrub(next ?? 1)}>
        <Icon name="right" size={17} />
      </button>
    </div>
  );
}

function amplitude({ re, im }: PairState[number]) {
  const x = Number(re.toFixed(2));
  const y = Number(im.toFixed(2));
  if (!y) return x.toFixed(2);
  if (!x) return y.toFixed(2) + "i";
  return x.toFixed(2) + (y > 0 ? "+" : "") + y.toFixed(2) + "i";
}

function signed(value: number, digits = 3) {
  const n = Number(value.toFixed(digits));
  return (n > 0 ? "+" : "") + n.toFixed(digits);
}

type ReadoutProps = {
  frame: PairFrame;
  bases: [Basis, Basis];
  setBases: (bases: [Basis, Basis]) => void;
  sample: Measurement | null;
  measure: (wire: Wire) => void;
  restore: () => void;
  playing: boolean;
};

function outcomeLabel(bases: [Basis, Basis], i: number) {
  return "|" + LABELS[bases[0]][i >> 1] + LABELS[bases[1]][i % 2] + "⟩";
}

function comparisonSummary(bases: [Basis, Basis], { difference, suggestion }: ReturnType<typeof compareDetectors>) {
  if (!difference) return suggestion ? `Same odds in ${bases.join("")}` : "Odds match in all 9 settings";
  const { event, current, goal } = difference;
  if (percent(current) === percent(goal)) return `Nearly identical odds in ${bases.join("")}`;

  let label;
  if (typeof event === "number") label = outcomeLabel(bases, event);
  else if (event === "agree") label = bases[0] === bases[1] ? "A and B agree" : "Same signs";
  else {
    const axis = bases[event === "A" ? 0 : 1];
    label = `${event} in |${LABELS[axis][0]}⟩`;
  }
  return <>{prose(label)} <b>{percent(current)}</b> vs <b>{percent(goal)}</b></>;
}

function TargetComparison({ frame, target, bases, setBases, sample, playing }: ReadoutProps & { target: PairState }) {
  const comparison = compareDetectors(frame.state, target, bases);
  const { current, goal, suggestion } = comparison;
  return (
    <>
      <table className="pairOdds" aria-label="Predicted joint probabilities">
        <thead>
          <tr>
            <th scope="col">{bases.join("")}</th>
            {current.map((_, i) => <th scope="col" key={i}><Tex>{outcomeLabel(bases, i)}</Tex></th>)}
          </tr>
        </thead>
        <tbody>
          {[current, goal].map((row, index) => (
            <tr key={index}>
              <th scope="row">{index ? "Target" : sample ? "Copy" : "State"}</th>
              {row.map((p, i) => (
                <td key={i}>
                  {percent(p)}
                  <div className="pairMeter"><i style={{ width: p * 100 + "%" }} /></div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="labPanelRow pairDifference">
        <span aria-live={playing ? "off" : "polite"}>{comparisonSummary(bases, comparison)}</span>
        {!playing && suggestion && <button onClick={() => setBases(suggestion)}
          title="Use the detector setting with the largest probability difference">
          Try {suggestion.join("")} <Icon name="arrow" size={15} />
        </button>}
      </div>
    </>
  );
}

function Readout({ target, ...props }: ReadoutProps & { target: PairState | null }) {
  const [comparing, setComparing] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const { bases, setBases } = props;
  function trySetting(setting: [Basis, Basis]) {
    setBases(setting);
    // The suggestion disappears once the new axes are selected.
    toggle.current?.focus({ preventScroll: true });
  }
  return (
    <section className="pairReadout" aria-label="Joint state">
      <div className="labPanelRow">
        {target ? <button className="pairSwitch" ref={toggle} onClick={() => setComparing(!comparing)}>
          <Icon name={comparing ? "back" : "target"} size={16} />
          {comparing ? "Joint state" : "Compare target"}
        </button> : <span className="labLabel">Joint state</span>}
        <div className="pairDetectors">
          {QUBITS.map((wire, i) => (
            <div key={wire} role="group" aria-label={`Detector ${wire}`}>
              <b>{wire}</b>
              {BASES.map((basis) => (
                <button key={basis} aria-label={`Detector ${wire} in ${basis}`} aria-pressed={bases[i] === basis}
                  onClick={() => setBases(i ? [bases[0], basis] : [basis, bases[1]])}><Tex>{basis}</Tex></button>
              ))}
            </div>
          ))}
        </div>
      </div>
      {comparing && target ? <TargetComparison {...props} target={target} setBases={trySetting} /> : <Amplitudes {...props} />}
    </section>
  );
}

function Amplitudes({ frame, bases, sample, measure, restore, playing }: ReadoutProps) {
  const { state, probabilities } = pairBasis(frame.state, bases);
  const correlation = probabilities[0] - probabilities[1] - probabilities[2] + probabilities[3];
  return (
    <>
      <div className="pairAmplitudes">
        {state.map((z, i) => {
          const label = outcomeLabel(bases, i);
          const value = amplitude(z);
          return (
            <div key={i} role="group" aria-label={label}>
              <div className="pairVector">
                <svg viewBox="-18 -18 36 36" aria-hidden="true">
                  <circle r="15.5" stroke="var(--line)" fill="none" />
                  <path d="M-16 0H16 M0-16V16" stroke="var(--line)" />
                  <line x2={z.re * 15.5} y2={-z.im * 15.5} stroke="var(--cyan)" strokeWidth="1.6" />
                  <circle cx={z.re * 15.5} cy={-z.im * 15.5} r="2.2" fill="var(--cyan)" />
                </svg>
                <span><Tex>{label}</Tex></span>
              </div>
              <span className="pairComplex" title={"Amplitude " + value}><Tex>{value}</Tex></span>
              <div className="pairMeter"><i style={{ width: probabilities[i] * 100 + "%" }} /></div>
              <b>{percent(probabilities[i])}</b>
            </div>
          );
        })}
      </div>
      <div className="labPanelRow pairMeasure">
        <span aria-live="polite">{sample ? prose(sample.report) : (
          <span title="Probability of matching signs minus probability of opposite signs">
            Correlation &nbsp;{signed(correlation)}
          </span>
        )}</span>
        <div>
          {QUBITS.map((wire) => (
            <button key={wire} disabled={playing} onClick={() => measure(wire)} title={`Measure qubit ${wire} on a copy`}>
              Measure {wire}
            </button>
          ))}
          {sample && <button className="pairRestore" onClick={restore}>Restore</button>}
        </div>
      </div>
    </>
  );
}

type EditorProps = {
  extended: boolean;
  wire: Wire;
  setWire: (wire: Wire) => void;
  puzzle: PairPuzzle;
  draft: Draft;
  playing: boolean;
  activeStep: number;
  select: (index: number) => void;
  edit: (gates: PairGate[], selected: number) => void;
  reset: () => void;
  undo: () => void;
  redo?: () => void;
  canUndo: boolean;
  canClear: boolean;
};

function gateLabel(gate: PairGate) {
  const { symbol, qubits } = pairGateInfo(gate);
  return qubits.length === 1 ? symbol + " on " + qubits[0] : symbol;
}

function GateColumn({ gate }: { gate: PairGate }) {
  const { qubits, symbol } = pairGateInfo(gate);
  if (qubits.length === 1) {
    return <span className={"pairTile wire" + qubits[0]}><Tex>{symbol}</Tex></span>;
  }
  return (
    <>
      <i className="pairLink" />
      {QUBITS.map((wire) => {
        const control = gate === "CZ" || (gate === "CNOT_AB" ? wire === "A" : wire === "B");
        const style = gate === "SWAP" ? "pairCross" : control ? "pairControl" : "pairFlip";
        return <i key={wire} className={style + " wire" + wire} />;
      })}
    </>
  );
}

function Editor({ extended, wire, setWire, puzzle, draft, playing, activeStep, select, edit, reset, undo, redo, canUndo, canClear }: EditorProps) {
  const [preview, setPreview] = useState<PairGate>();
  const { gates, selected } = draft;
  const { gateLimit, allowedGates } = puzzle;
  const full = gates.length === gateLimit;
  const singles = allowedGates.filter((gate) => pairGateInfo(gate).qubits.length === 1);
  const symbols = [...new Set(singles.map((gate) => pairGateInfo(gate).symbol))];
  const joint = allowedGates.filter((gate) => pairGateInfo(gate).qubits.length === 2);

  function add(gate: PairGate) {
    if (full) edit(gates.map((item, i) => i === selected ? gate : item), selected);
    else edit([...gates, gate], gates.length);
    setPreview(undefined);
  }

  function move(from: number, to: number) {
    edit(reordered(gates, from, to), to);
  }
  const sort = useGateDrag(gates, false, gateLimit, (next, index) => {
    setPreview(undefined);
    edit(next, index);
  });
  const inspecting = sort.preview?.gate ?? preview ?? gates[playing ? activeStep : selected];

  function choice(gate: PairGate) {
    const info = pairGateInfo(gate);
    // In the space between wires keep the explicit A/B choice. Aiming at a
    // wire directly can only pick a variant available for this mission.
    function onWire(y: number) {
      if (y >= .4 && y <= .6) return gate;
      const destination = y < .4 ? "A" : "B";
      return singles.find(key => pairGateInfo(key).symbol === info.symbol && pairGateInfo(key).qubits[0] === destination);
    }
    return (
      <button key={gate} {...sort.tool(gate, info.qubits.length === 1 ? onWire : undefined)}
        title={info.description} aria-label={`${full ? "Replace with" : "Add"} ${gateLabel(gate)}`}
        onClick={() => add(gate)} onFocus={() => setPreview(gate)} onBlur={() => setPreview(undefined)}
        onMouseEnter={() => setPreview(gate)} onMouseLeave={() => setPreview(undefined)}>
        <Tex>{info.symbol}</Tex>
      </button>
    );
  }

  return (
    <section className="labEdit pairEditor" aria-label="Two-wire circuit editor">
      <div className="labPanelRow">
        <span className="labLabel">Circuit &ensp;{gates.length} / {gateLimit}</span>
        <div className="labEditTools">
          <button title="Undo" aria-label="Undo" disabled={!canUndo} onClick={undo}><Icon name="undo" size={17} /></button>
          {redo && <button title="Redo" aria-label="Redo" onClick={redo}><Icon name="redo" size={17} /></button>}
          <button title="Clear circuit" aria-label="Clear circuit" disabled={!canClear} onClick={reset}><Icon name="reset" size={17} /></button>
        </div>
      </div>
      <div {...sort.row} className="pairWires" role="group" aria-label="Gate sequence"
        style={{gridTemplateColumns:`26px repeat(${gateLimit}, minmax(0, 1fr))`}}>
        <div className="pairEnds"><span>A</span><span>B</span></div>
        {sort.tiles.map(({index:i, gate}) => (
          <button key={i} {...sort.gate(i)} aria-label={`Select gate ${i + 1}, ${gateLabel(gate)}`}
            aria-pressed={i === (sort.preview?.from ?? selected) && !playing} className={activeStep === i ? "pairLiveGate" : ""}
            onClick={() => select(i)}><GateColumn gate={gate} /></button>
        ))}
        {Array.from({ length: gateLimit - sort.occupied }, (_, i) =>
          <span className="pairSlot" key={i}>{number(sort.occupied + i)}</span>)}
      </div>
      <div className="labPanelRow labSelection">
        <span>{sort.preview ? <strong>{sort.hint} </strong>
          : extended && full && !playing && <strong>Replace {number(selected)} · </strong>}
          {inspecting ? prose(pairGateInfo(inspecting).description) : "Drag gates here"}</span>
        {extended && <div className="labEditTools">
            <button disabled={!selected} onClick={() => move(selected, selected - 1)} aria-label="Move left" title="Move left"><Icon name="left" size={18} /></button>
            <button disabled={selected >= gates.length - 1} onClick={() => move(selected, selected + 1)} aria-label="Move right" title="Move right"><Icon name="right" size={18} /></button>
          <button disabled={!gates.length} onClick={() => edit(gates.filter((_, i) => i !== selected), selected)}
            aria-label="Remove gate" title="Remove gate"><Icon name="close" size={17} /></button>
        </div>}
      </div>
      <div {...sort.palette} className="pairPalette">
        <div className="pairWireChoice" role="group" aria-label="Single-qubit gate destination">
          {QUBITS.map((q) => <button key={q} aria-label={`Use wire ${q}`} aria-pressed={q === wire}
            onClick={() => setWire(q)}>{q}</button>)}
        </div>
        <div className="pairGateKeys" style={{ gridTemplateColumns: `repeat(${Math.min(4, symbols.length)}, 1fr)` }}>
          {symbols.map((symbol) => {
            const gate = singles.find((key) => {
              const info = pairGateInfo(key);
              return info.symbol === symbol && info.qubits[0] === wire;
            });
            return gate ? choice(gate) : <button key={symbol} disabled title={`Unavailable on ${wire}`}><Tex>{symbol}</Tex></button>;
          })}
        </div>
        <span className="labLabel">Pair</span>
        <div className="pairGateKeys" style={{ gridTemplateColumns: `repeat(${joint.length}, 1fr)` }}>
          {joint.map(choice)}
        </div>
      </div>
    </section>
  );
}

function Session({ puzzle, index, best, dialog, options, click, finish, advance }: SessionProps) {
  const history = useCircuitDraft<PairGate>();
  const draft = { gates: history.gates, selected: history.selection ?? 0 };
  const [wire, setWire] = useState<Wire>("A");
  const [bell, setBell] = useState(false);
  const entry = useRef<HTMLButtonElement>(null);
  const scroll = useRef(0);
  const [played, setPlayed] = useState<PairGate[]>([]);
  const [playing, setPlaying] = useState(false);
  const [complete, setComplete] = useState(false);
  const [playedTime, setProgress] = useState(0);
  const [resetView, setResetView] = useState(0);
  const [lesson, setLesson] = useState(false);
  const [bases, setBases] = useState<[Basis, Basis]>(["Z", "Z"]);
  const [sample, setSample] = useState<Measurement | null>(null);
  const [source, setSource] = useState(puzzle);
  const playhead = useRef(0);
  const recorded = useMemo(() => simulatePair(source, played), [source, played]);
  const preview = useDraftPreview(draft.gates, played, stepAtTime(recorded.boundaries, playedTime));
  const shown = preview.live?.gates ?? played;
  const run = useMemo(() => shown === played ? recorded : simulatePair(source, shown), [source, played, shown, recorded]);
  const progress = preview.live ? timeAtStep(run.boundaries, preview.live.step) : playedTime;
  const duration = Math.max(1300, Math.min(9000, run.duration * 1200)) / options.speed;
  // A measurement acts on a copy, so it cannot change the circuit, replay or score.
  const view = useMemo(() => sample ? simulatePair({ ...source, initial: sample.state }, []) : run, [source, run, sample]);
  const frame = useMemo(() => view.at(sample ? 0 : progress), [view, sample, progress]);
  const sandbox = !puzzle.target;
  const dirty = played.length !== draft.gates.length || played.some((gate, i) => gate !== draft.gates[i]);
  const finished = complete && progress === 1 && !dirty && !playing && (!preview.live || shown === draft.gates);
  const outcome = run.solved ? "win" : "miss";
  const resume = !preview.live && played.length > 0 && progress < 1 && !dirty;
  const active = playing && !dialog;
  const current = played[frame.gateIndex];
  const activeWire = current && pairGateInfo(current).qubits;
  useSignal(active && options.sound, .2 + .8 * frame.concurrence,
    activeWire?.length === 1 ? activeWire[0] === "A" ? -.7 : .7 : 0);

  function seek(t: number) {
    playhead.current = t;
    setProgress(t);
    setSample(null);
    if (t >= 1 && !complete) {
      setComplete(true);
      if (!sandbox) finish?.(run);
    }
  }

  useLayoutEffect(() => {
    if (!active) return;
    const start = performance.now() - playhead.current * duration;
    let id = requestAnimationFrame(tick);
    function tick(now: number) {
      const time = Math.min(1, Math.max(0, (now - start) / duration));
      seek(time);
      if (time < 1) id = requestAnimationFrame(tick);
      else setPlaying(false);
    }
    return () => cancelAnimationFrame(id);
  }, [active, run, duration]);

  function start(replay = false) {
    if (playing || !(replay ? played : draft.gates).length) return;
    click();
    preview.stop();
    if (!replay && !resume) {
      setPlayed(draft.gates);
      setComplete(false);
    }
    if (replay || !resume) seek(0);
    else setSample(null);
    setPlaying(true);
  }

  function beginEdit() {
    setPlaying(false);
    setSample(null);
    preview.preview();
    click();
  }

  function edit(gates: PairGate[], selected: number) {
    if (gates.length > puzzle.gateLimit) return;
    beginEdit();
    history.edit(() => gates, Math.max(0, Math.min(selected, gates.length - 1)));
  }

  function undo(redo = false) {
    if (!(redo ? history.canRedo : history.canUndo)) return;
    beginEdit();
    if (redo) history.redo();
    else history.undo();
  }

  function reset() {
    if (draft.gates.length) edit([], 0);
    else click();
    setPlaying(false);
    preview.stop();
    setPlayed([]);
    setComplete(false);
    seek(0);
  }

  function prepare(item: PairPuzzle) {
    reset();
    history.clear();
    setSource(item);
  }

  function measure(wire: Wire) {
    click();
    const basis = bases[wire === "A" ? 0 : 1];
    const result = measurePair(frame.state, wire, basis);
    const label = LABELS[basis][result.outcome];
    setSample({ state: result.state, report: `${wire} → |${label}⟩ · ${percent(result.probability)}` });
  }

  function backToCircuit() {
    setBell(false);
    requestAnimationFrame(() => {
      entry.current?.focus({ preventScroll: true });
      window.scrollTo(0, scroll.current);
    });
  }

  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (dialog || event.repeat || event.altKey) return;
      if (bell) {
        if (event.key === "Escape") backToCircuit();
        return;
      }
      if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return;
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (key === "z" || key === "y") {
          event.preventDefault();
          undo(key === "y" || event.shiftKey);
        }
        return;
      }
      if (event.key.toLowerCase() === "r") start();
      if (event.key === "Backspace") {
        event.preventDefault();
        undo();
      }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [bell, dialog, draft, history, playing, resume]);

  if (bell) return <BellBench current={frame.state} back={backToCircuit} click={click} />;

  return (
    <section className="labBench">
      <div className="labStage">
        <div className="labViewport">
          <PairScene run={view} progress={sample ? 0 : progress} resetView={resetView} bases={bases} target={puzzle.target}
            movie={!preview.live && played.length && !sample ? {name:"pair",seconds:duration/1000} : undefined}/>
          {complete && !sandbox && <ResultCue outcome={outcome} hidden={!finished} />}
          <button className="labOrbit" title="Reset view" aria-label="Reset view" onClick={() => setResetView((v) => v + 1)}>
            <Icon name="orbit" size={23} />
          </button>
          <div className="pairConcurrence" title="0 means separable and 1 means maximally entangled">
            <span className="labLabel">Concurrence</span><b>{frame.concurrence.toFixed(3)}</b>
          </div>
        </div>
        <Timeline run={run} progress={progress} played={shown} measuring={!!sample}
          scrub={(value) => {
            if (preview.live) {
              setSample(null);
              return preview.seek(stepAtTime(run.boundaries, value));
            }
            setPlaying(false);
            seek(value);
          }} />
        <Readout frame={frame} target={puzzle.target} bases={bases} setBases={setBases} sample={sample} measure={measure}
          restore={() => { click(); setSample(null); }} playing={playing} />
      </div>
      <div className="labConsole">
        <section className="labBrief">
          {!sandbox && <div className="labPanelRow">
            <span className="labLabel">Mission {number(index)} / {PAIR_PUZZLES.length}</span>
            <span className="pairBest">{best !== undefined ? "Best " + percent(best) : "Fidelity ≥ " + percent(pairThreshold)}</span>
          </div>}
          <h1>{puzzle.title}</h1>
          <p>{prose(puzzle.mission)}</p>
          <div className="pairGoal">
            <span>Start</span><b>{source.initialLabel.includes("⟩")?<Tex>{source.initialLabel}</Tex>:source.initialLabel}</b>
            {puzzle.target && <><span>Target</span><b><Tex>{puzzle.targetLabel}</Tex></b></>}
          </div>
          {sandbox && <div className="pairPrepare">
            <button disabled={playing} onClick={() => prepare({ ...puzzle, initial: frame.state, initialLabel: "Captured state" })}>
              Use current state
            </button>
            <button disabled={playing || source === puzzle} onClick={() => prepare(puzzle)}>Reset to <Tex>|00⟩</Tex></button>
          </div>}
        </section>
        <Editor extended={options.extended} wire={wire} setWire={setWire} draft={draft} puzzle={puzzle} playing={playing} activeStep={dirty || sample || progress === 1 ? -1 : frame.gateIndex}
          canClear={draft.gates.length > 0 || played.length > 0}
          select={history.select} edit={edit} reset={reset} undo={() => undo()} canUndo={history.canUndo}
          redo={history.canRedo ? () => undo(true) : undefined} />
        <div className="pairCompare" role="group" aria-label="Matching detector axes">
          <button className="bellOpen" disabled={playing} title="Test Bell correlations on copies of the displayed state"
            onClick={() => {
              click();
              scroll.current = window.scrollY;
              setBell(true);
              window.scrollTo(0, 0);
            }} ref={entry}>
            Bell test <Icon name="arrow" size={16} />
          </button>
          {BASES.map((axis, i) => (
            <button key={axis} aria-label={`Compare in ${axis}`} title={`Set both detectors to ${axis}`}
              aria-pressed={bases[0] === axis && bases[1] === axis} onClick={() => setBases([axis, axis])}>
              <span><Tex>{axis+axis}</Tex></span><b>{signed(frame.correlations[i], 2)}</b>
            </button>
          ))}
        </div>
        <div className="labResponse">
          <div className="labPanelRow">
            <span aria-live="polite" data-outcome={finished && !sandbox ? outcome : undefined}>
              {finished && !sandbox && <Icon name={run.solved ? "check" : "close"} size={18} />}
              {finished && run.final.score !== null ? (run.solved ? "Solved" : "Try again") + " · " + percent(run.final.score)
                : playing ? "Running" : preview.live ? "Live preview" : resume ? "Paused" : played.length ? dirty ? "Draft changed" : "Run complete"
                : draft.gates.length ? "Ready to run" : "Choose a gate to begin"}
            </span>
            <button aria-expanded={lesson} onClick={() => setLesson(!lesson)}>
              How it works <Icon name={lesson ? "close" : "guide"} size={16} />
            </button>
          </div>
          {finished && run.constraint && <p>{run.constraint}</p>}
          {lesson && <p>{prose(puzzle.lesson)}</p>}
        </div>
        <div className="labTransport">
          <button className="labRun" disabled={!draft.gates.length} onClick={() => playing ? setPlaying(false) : start()}>
            {playing ? <i className="labPause" /> : <Icon name="play" size={15} />}
            {playing ? "Pause" : resume ? "Resume" : "Run"}
          </button>
          <button disabled={playing || !played.length} title="Replay the last run" onClick={() => start(true)}>
            <Icon name="replay" size={17} />Replay
          </button>
          {finished && run.solved && advance && <button className="labNext" onClick={advance}>
            {index + 1 === PAIR_PUZZLES.length ? "Menu" : "Next"}<Icon name="arrow" size={17} />
          </button>}
        </div>
      </div>
    </section>
  );
}
